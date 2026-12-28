"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { logAction } from "@/lib/audit";
import { redirect } from "next/navigation";
import { nightIso, shortDate, todayIso } from "@/lib/dates";
import { notify, notifyOrganizers } from "@/lib/notify";
import { purgeGameDay } from "@/lib/purgeDay";
import { recomputeDay } from "@/lib/results";
import { isVoidTable, nextSlot, notStarted } from "@/lib/openSlot";
import { parseDecimal } from "@/lib/ranking";
import { clockRemaining, currentPredator, finalVps, nameList, shuffle, tableTie, tableVpError, tableWinner, type LiveSeat } from "@/lib/seating";
import { autoPublishOn, seatingDrawOn } from "@/lib/settings";
import { WIN_METHODS, winMethodLabel } from "@/lib/winMethods";
import { MAX_SEATS, MIN_SEATS } from "@/lib/tableSize";
import type { ActionState } from "./state";

const DURATIONS = [60, 90, 105, 120, 150];

/** Lê a mesa e confere se quem pediu pode mexer nela: o organizador, quem está sentado nela ou quem abriu a mesa. */
async function loadTable(formData: FormData) {
  const player = await requirePlayer();
  const gameDayId = Number(formData.get("gameDayId"));
  const round = Number(formData.get("round"));
  const tableNumber = Number(formData.get("tableNumber"));
  const db = await getDb();
  const seatsWhere = and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round), eq(schema.tableSeats.tableNumber, tableNumber));
  const clockWhere = and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, round), eq(schema.tableClocks.tableNumber, tableNumber));
  const [seats, [clock], [day]] = await Promise.all([
    db.select().from(schema.tableSeats).where(seatsWhere),
    db.select().from(schema.tableClocks).where(clockWhere),
    db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId)),
  ]);
  if (!day || (!seats.length && !clock)) return null;
  const canControl = player.isOrganizer || seats.some((s) => s.playerId === player.id) || clock?.createdBy === player.id;
  if (!canControl) return null;
  const names = new Map(
    (await db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players)).map((p) => [p.id, p.name]),
  );
  const where = `${round}ª partida, mesa ${tableNumber}`;
  /** Registra quem fez o quê nesta mesa. */
  const log = (action: string, text: string) => logAction(player.id, action, `${where}: ${text}`, gameDayId);
  const done = () => {
    revalidatePath(`/mesa/${gameDayId}/${round}/${tableNumber}`);
    revalidatePath(`/mesa/${gameDayId}/${round}`);
    revalidatePath(`/mesa/${gameDayId}`);
    revalidatePath(`/organizador/dias/${gameDayId}`);
    revalidatePath("/jogar");
  };
  const key = { gameDayId, round, tableNumber };
  const target = [schema.tableClocks.gameDayId, schema.tableClocks.round, schema.tableClocks.tableNumber];
  /** Validada: congelada até o organizador reabrir. */
  const locked = Boolean(clock?.validatedAt);
  return { db, player, day, gameDayId, round, tableNumber, key, target, seats, clock, clockWhere, done, names, log, locked, where };
}

type Table = NonNullable<Awaited<ReturnType<typeof loadTable>>>;

const live = (seats: Table["seats"]): LiveSeat[] =>
  seats.map((s) => ({ seat: s.seat, playerId: s.playerId, outAt: s.outAt?.getTime() ?? null, oustedBy: s.oustedBy, withdrew: s.withdrew }));

/**
 * Validação cruzada: mesa em que um organizador jogou é validada por outro organizador.
 * Só quando não há outro organizador ativo ele mesmo pode validar.
 */
async function crossCheck(t: Table): Promise<boolean> {
  if (!t.seats.some((s) => s.playerId === t.player.id)) return true;
  const others = await t.db
    .select({ id: schema.players.id })
    .from(schema.players)
    .where(and(eq(schema.players.isOrganizer, true), eq(schema.players.active, true)));
  return !others.some((o) => o.id !== t.player.id);
}

/** VP digitado para cada lugar ao encerrar ou corrigir. null: não veio (vale a conta das eliminações); "erro": a soma não fecha. */
function typedVps(t: Table, formData: FormData): Map<number, number> | null | "erro" {
  if (!t.seats.every((s) => formData.has(`vp_${s.playerId}`))) return null;
  const vps = t.seats.map((s) => parseDecimal(formData.get(`vp_${s.playerId}`)));
  if (tableVpError(vps, t.seats.length)) return "erro";
  return new Map(t.seats.map((s, i) => [s.playerId, vps[i]]));
}

/** Como a mesa terminou, para o registro. */
function outcome(t: Table, vps: Map<number, number>, seats: LiveSeat[]): string {
  const winner = winnerIn(vps);
  if (winner) return `${t.names.get(winner)} venceu a mesa`;
  const tied = tableTie(seats.map((s) => ({ ...s, vp: vps.get(s.playerId) ?? 0 })));
  return tied.length ? `empate entre ${nameList(tied.map((id) => t.names.get(id)?.split(" ")[0] ?? "?"))}` : "ninguém venceu a mesa";
}
const winnerIn = (vps: Map<number, number>) => tableWinner([...vps].map(([playerId, vp]) => ({ playerId, vp })));
const vpList = (t: Table, vps: Map<number, number>) => [...vps].map(([id, vp]) => `${t.names.get(id)?.split(" ")[0]} ${String(vp).replace(".", ",")}`).join(", ");

/** Fecha a mesa: grava o VP final de cada lugar, quem venceu e para o relógio. */
async function closeTable(t: Table, vps: Map<number, number>, championId: number | null, now: Date) {
  // Resultado novo: as confirmações dos jogadores começam do zero.
  for (const s of t.seats) await t.db.update(schema.tableSeats).set({ vp: vps.get(s.playerId) ?? 0, confirmedAt: null, contest: "" }).where(eq(schema.tableSeats.id, s.id));
  const pausedAt = t.clock?.startedAt && !t.clock.pausedAt ? now : (t.clock?.pausedAt ?? null);
  await t.db
    .insert(schema.tableClocks)
    .values({ ...t.key, championId, endedAt: now, pausedAt })
    .onConflictDoUpdate({ target: t.target, set: { championId, endedAt: now, pausedAt } });
}

/** Valida a mesa: entra no placar oficial, o dia passa a aparecer no leaderboard e os jogadores recebem o aviso. */
async function publishTable(t: Table, now: Date) {
  await t.db
    .insert(schema.tableClocks)
    .values({ ...t.key, validatedAt: now, validatedBy: t.player.id })
    .onConflictDoUpdate({ target: t.target, set: { validatedAt: now, validatedBy: t.player.id } });
  await recomputeDay(t.gameDayId);
  if (!t.day.validatedAt) await t.db.update(schema.gameDays).set({ validatedAt: now, validatedBy: t.player.id }).where(eq(schema.gameDays.id, t.gameDayId));
  await notify(
    t.seats.map((s) => s.playerId),
    `A mesa ${t.tableNumber} de ${shortDate(t.day.date)} foi validada e já está no placar oficial. Informe o deck que você usou em Meus jogos.`,
    "/meus-jogos",
  );
  for (const p of ["/leaderboard", "/jogadores", "/market-square", "/meus-jogos", "/minhas-estatisticas", "/retrospectiva"]) revalidatePath(p);
  revalidatePath("/jogadores/[id]", "page");
}

/** Mesa recém-encerrada: os pontos vão direto para o placar, se a configuração estiver ligada. Torneio e mesa com menos de 1 minuto ficam de fora. */
async function autoPublish(t: Table, now: Date) {
  if (t.day.kind === "torneio" || !(await autoPublishOn())) return;
  const [clock] = await t.db.select().from(schema.tableClocks).where(t.clockWhere);
  if (isVoidTable(t.seats.map((s) => ({ ...s, vp: 0 })), clock)) return;
  await publishTable(t, now);
  await t.log("mesa.validar", "pontos publicados no placar ao encerrar a mesa");
}

/**
 * Comanda o relógio de uma mesa.
 * op: start | pause | resume | reset | duration
 */
export async function tableClock(formData: FormData) {
  const t = await loadTable(formData);
  if (!t) return;
  const { db, clock, clockWhere } = t;
  const op = String(formData.get("op") ?? "");
  // Comando feito sem internet chega depois com a hora em que foi dado no aparelho (até 12 horas antes).
  const at = Number(formData.get("at"));
  const real = Date.now();
  const now = Number.isFinite(at) && at > real - 12 * 3600_000 && at <= real + 60_000 ? new Date(at) : new Date(real);
  const base = t.key;
  const target = t.target;
  if (clock?.endedAt || t.locked) return t.done();
  if (op === "start" && t.seats.length < 2) return t.done();

  const OPS: Record<string, string> = { start: "começou o relógio", pause: "pausou o relógio", resume: "continuou o relógio", reset: "zerou o relógio" };
  if (OPS[op] || op === "duration")
    await t.log("mesa.relogio", (op === "duration" ? `mudou a duração para ${formData.get("minutes")} min` : OPS[op]) + (now.getTime() < real - 60_000 ? " (sem internet, enviado depois)" : ""));
  if (op === "start" && !clock?.startedAt) {
    await db.insert(schema.tableClocks).values({ ...base, startedAt: now, pausedAt: null, pausedMs: 0 }).onConflictDoUpdate({ target, set: { startedAt: now, pausedAt: null, pausedMs: 0 } });
  } else if (op === "pause" && clock?.startedAt && !clock.pausedAt) {
    await db.update(schema.tableClocks).set({ pausedAt: now }).where(clockWhere);
  } else if (op === "resume" && clock?.pausedAt) {
    await db
      .update(schema.tableClocks)
      .set({ pausedAt: null, pausedMs: clock.pausedMs + Math.max(0, now.getTime() - clock.pausedAt.getTime()) })
      .where(clockWhere);
  } else if (op === "reset" && clock) {
    await db.update(schema.tableClocks).set({ startedAt: null, pausedAt: null, pausedMs: 0 }).where(clockWhere);
  } else if (op === "duration") {
    const min = Number(formData.get("minutes"));
    if (!DURATIONS.includes(min)) return;
    // Torneio: rodada de no mínimo 2 horas (regra 3.1.1).
    if (t.day.kind === "torneio" && min < 120) return t.done();
    await db.insert(schema.tableClocks).values({ ...base, durationMin: min }).onConflictDoUpdate({ target, set: { durationMin: min } });
  }
  t.done();
}

/** Elimina um jogador: guarda a hora e dá 1 VP ao predador dele. Se sobrar um só, ele ganha +1 VP e a mesa encerra. */
export async function eliminatePlayer(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.clock?.endedAt || t.locked) return;
  const playerId = Number(formData.get("playerId"));
  const seat = t.seats.find((s) => s.playerId === playerId);
  if (!seat || seat.outAt) return t.done();
  const seats = live(t.seats);
  // Withdraw (regra 3.7.2): sai com ½ VP e ninguém ganha VP pela saída.
  const withdrew = formData.get("withdraw") === "1";
  // O VP vai para o predador, salvo quando uma carta manda para outro jogador (regra 3.7.2).
  const raw = String(formData.get("by") ?? "");
  const chosen = raw && seats.some((s) => s.playerId === Number(raw) && s.outAt == null && s.playerId !== playerId) ? Number(raw) : null;
  const predator = withdrew ? null : raw === "ninguem" ? null : (chosen ?? currentPredator(seats, playerId));
  const now = new Date();
  await t.db.update(schema.tableSeats).set({ outAt: now, oustedBy: predator, withdrew }).where(eq(schema.tableSeats.id, seat.id));
  await t.log(
    withdrew ? "mesa.withdraw" : "mesa.eliminar",
    withdrew ? `${t.names.get(playerId)} saiu com Withdraw (½ VP)` : `eliminou ${t.names.get(playerId)} (VP para ${predator ? t.names.get(predator) : "ninguém"})`,
  );
  const after = seats.map((s) => (s.playerId === playerId ? { ...s, outAt: now.getTime(), oustedBy: predator, withdrew } : s));
  const alive = after.filter((s) => s.outAt == null);
  if (alive.length === 1) {
    // Ficar por último não basta: vence quem tem mais VP, com pelo menos 2, mesmo que já tenha sido eliminado.
    const vps = finalVps(after);
    const winner = winnerIn(vps);
    await closeTable(t, vps, winner, now);
    await t.log("mesa.encerrar", `${t.names.get(alive[0].playerId)} ficou por último; ${outcome(t, vps, after)}`);
    await autoPublish(t, now);
  }
  t.done();
}

/** Desfaz uma eliminação feita por engano. */
export async function undoElimination(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.clock?.endedAt || t.locked) return;
  const seat = t.seats.find((s) => s.playerId === Number(formData.get("playerId")));
  if (!seat) return;
  await t.db.update(schema.tableSeats).set({ outAt: null, oustedBy: null, withdrew: false }).where(eq(schema.tableSeats.id, seat.id));
  await t.log("mesa.desfazer", `desfez a eliminação de ${t.names.get(seat.playerId)}`);
  t.done();
}

/**
 * Encerra a mesa com o VP de cada um; vence quem tem mais VP, com pelo menos 2.
 * Sem VP digitado, vale a conta das eliminações, com ½ VP para quem ainda está jogando.
 * Numa mesa já encerrada, o organizador corrige o VP por aqui, e o placar é refeito.
 * O organizador pode mandar validate=1 para encerrar e já publicar no placar oficial.
 */
export async function declareChampion(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.seats.length < 2) return;
  const typed = typedVps(t, formData);
  if (typed === "erro") return t.done();
  const now = new Date();
  if (!t.clock?.endedAt) {
    if (t.locked) return;
    const vps = typed ?? finalVps(live(t.seats));
    const winner = winnerIn(vps);
    await closeTable(t, vps, winner, now);
    await t.log("mesa.encerrar", `encerrou a mesa (${vpList(t, vps)}); ${outcome(t, vps, live(t.seats))}`);
    if (formData.get("validate") === "1" && t.player.isOrganizer && (await crossCheck(t))) {
      await publishTable(t, now);
      await t.log("mesa.validar", "validou a mesa e publicou no placar oficial");
    } else await autoPublish(t, now);
  } else if (t.player.isOrganizer && typed) {
    for (const s of t.seats) await t.db.update(schema.tableSeats).set({ vp: typed.get(s.playerId)!, contest: "" }).where(eq(schema.tableSeats.id, s.id));
    await t.db.update(schema.tableClocks).set({ championId: winnerIn(typed) }).where(t.clockWhere);
    await t.log("mesa.vp", `corrigiu o VP (${vpList(t, typed)})`);
    if (t.locked) {
      await recomputeDay(t.gameDayId);
      for (const p of ["/leaderboard", "/jogadores", "/meus-jogos", "/minhas-estatisticas"]) revalidatePath(p);
    }
  }
  t.done();
}

/** Quem jogou manda a mesa encerrada para o organizador validar. */
export async function submitTable(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.locked || !t.clock?.endedAt || t.clock.submittedAt) return;
  await t.db.update(schema.tableClocks).set({ submittedAt: new Date(), submittedBy: t.player.id }).where(t.clockWhere);
  await notifyOrganizers(
    `${t.names.get(t.player.id)?.split(" ")[0] ?? "Um jogador"} mandou a mesa ${t.tableNumber} de ${shortDate(t.day.date)} para validação.`,
    `/mesa/${t.gameDayId}/${t.round}/${t.tableNumber}`,
  );
  await t.log("mesa.enviar", "mandou a mesa para validação");
  t.done();
}

/** Marca como o campeão venceu (bleed, combate, voto, tempo ou outro). Depois de validada, só o organizador muda. */
export async function setWinMethod(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || !t.clock?.endedAt || (t.locked && !t.player.isOrganizer)) return;
  const method = String(formData.get("method") ?? "");
  const value = WIN_METHODS.some((m) => m.key === method) ? method : null;
  await t.db.update(schema.tableClocks).set({ winMethod: value }).where(t.clockWhere);
  await t.log("mesa.como-venceu", value ? `marcou que o campeão venceu por ${winMethodLabel(value)}` : "tirou como o campeão venceu");
  t.done();
}

/** O organizador valida uma mesa já encerrada. */
export async function validateTable(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || !t.player.isOrganizer || t.locked || !t.clock?.endedAt) return;
  if (!(await crossCheck(t))) return t.done();
  await publishTable(t, new Date());
  await t.log("mesa.validar", "validou a mesa e publicou no placar oficial");
  t.done();
}

/** Reabre uma mesa encerrada (só o organizador): tira o VP, o campeão e a validação, mantém as eliminações. */
export async function reopenTable(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || !t.player.isOrganizer || !t.clock?.endedAt) return;
  for (const s of t.seats) await t.db.update(schema.tableSeats).set({ vp: null, confirmedAt: null, contest: "" }).where(eq(schema.tableSeats.id, s.id));
  await t.db
    .update(schema.tableClocks)
    .set({ endedAt: null, championId: null, submittedAt: null, submittedBy: null, validatedAt: null, validatedBy: null })
    .where(t.clockWhere);
  await recomputeDay(t.gameDayId);
  await t.log("mesa.reabrir", t.locked ? "tirou a mesa do placar oficial e reabriu" : "reabriu a mesa");
  if (t.locked) for (const p of ["/leaderboard", "/jogadores", "/meus-jogos", "/minhas-estatisticas"]) revalidatePath(p);
  t.done();
}

/** Coloca um jogador num lugar da mesa, antes de a partida começar. */
export async function seatPlayer(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.locked || t.clock?.startedAt || t.clock?.endedAt) return;
  const seat = Number(formData.get("seat"));
  const playerId = Number(formData.get("playerId"));
  const max = t.clock?.seatCount ?? 6;
  if (!Number.isInteger(seat) || seat < 1 || seat > max || !t.names.has(playerId)) return;
  if (t.seats.some((s) => s.playerId === playerId)) return t.done();
  const taken = t.seats.find((s) => s.seat === seat);
  if (taken) await t.db.delete(schema.tableSeats).where(eq(schema.tableSeats.id, taken.id));
  else if (t.seats.length >= max) return;
  await t.db.insert(schema.tableSeats).values({ ...t.key, seat, playerId });
  if (playerId !== t.player.id) await notify([playerId], `Você está na mesa ${t.tableNumber} de ${shortDate(t.day.date)}, no ${seat}º lugar.`, `/mesa/${t.gameDayId}/${t.round}/${t.tableNumber}`);
  await t.log("mesa.sentar", `colocou ${t.names.get(playerId)} no ${seat}º lugar`);
  t.done();
}

/** Tira um jogador da mesa antes de a partida começar. */
export async function unseatPlayer(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.locked || t.clock?.startedAt || t.clock?.endedAt) return;
  const seat = t.seats.find((s) => s.seat === Number(formData.get("seat")));
  if (!seat) return;
  await t.db.delete(schema.tableSeats).where(eq(schema.tableSeats.id, seat.id));
  await t.log("mesa.levantar", `tirou ${t.names.get(seat.playerId)} do ${seat.seat}º lugar`);
  t.done();
}

/** Sorteia a ordem dos jogadores já sentados (só quando o sorteio está ligado nas configurações). */
export async function shuffleSeats(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.locked || t.clock?.startedAt || t.clock?.endedAt || t.seats.length < 2) return;
  if (!(await seatingDrawOn())) return;
  const order = shuffle(t.seats.map((s) => s.playerId));
  await t.db.delete(schema.tableSeats).where(and(eq(schema.tableSeats.gameDayId, t.gameDayId), eq(schema.tableSeats.round, t.round), eq(schema.tableSeats.tableNumber, t.tableNumber)));
  await t.db.insert(schema.tableSeats).values(order.map((playerId, i) => ({ ...t.key, seat: i + 1, playerId })));
  await t.log("mesa.sortear", `sorteou os lugares: ${order.map((id) => t.names.get(id)?.split(" ")[0]).join(", ")}`);
  t.done();
}

/** Apaga uma mesa que ainda não começou (aberta por engano). */
export async function deleteTable(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.locked || t.clock?.startedAt || t.clock?.endedAt) return;
  if (!t.player.isOrganizer && t.clock?.createdBy !== t.player.id) return;
  await t.db.delete(schema.tableSeats).where(and(eq(schema.tableSeats.gameDayId, t.gameDayId), eq(schema.tableSeats.round, t.round), eq(schema.tableSeats.tableNumber, t.tableNumber)));
  await t.db.delete(schema.tableClocks).where(t.clockWhere);
  await t.log("mesa.apagar", "apagou a mesa antes de começar");
  t.done();
  redirect("/jogar");
}

/**
 * O organizador cancela uma mesa em qualquer estado (por exemplo, uma mesa de teste):
 * apaga os lugares e o relógio, tira a mesa do placar e apaga os avisos dela para todo mundo.
 * Se o dia ficou sem nenhuma mesa e já passou (ou foi aberto pela tela Jogar), o dia também some de tudo.
 */
export async function cancelTable(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || !t.player.isOrganizer) return;
  const { db, gameDayId, round, tableNumber } = t;
  const playerIds = t.seats.map((s) => s.playerId);
  const date = shortDate(t.day.date);
  await db.delete(schema.tableSeats).where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round), eq(schema.tableSeats.tableNumber, tableNumber)));
  await db.delete(schema.tableClocks).where(t.clockWhere);

  // Avisos que apontam para a mesa (sentar, sortear, enviar para validação) e o de mesa validada.
  await db.delete(schema.notifications).where(eq(schema.notifications.href, `/mesa/${gameDayId}/${round}/${tableNumber}`));
  if (playerIds.length)
    await db
      .delete(schema.notifications)
      .where(and(inArray(schema.notifications.playerId, playerIds), like(schema.notifications.text, `A mesa ${tableNumber} de ${date} foi validada%`)));

  // Tira a mesa do placar: refaz o dia só com as mesas validadas que sobraram.
  const [rest, clocks] = await Promise.all([
    db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, gameDayId)),
    db.select().from(schema.tableClocks).where(eq(schema.tableClocks.gameDayId, gameDayId)),
  ]);
  const stillPlaying = new Set(rest.map((s) => s.playerId));
  const gone = playerIds.filter((id) => !stillPlaying.has(id));
  if (gone.length) {
    await db.delete(schema.results).where(and(eq(schema.results.gameDayId, gameDayId), inArray(schema.results.playerId, gone)));
    await db.delete(schema.notifications).where(and(inArray(schema.notifications.playerId, gone), eq(schema.notifications.text, `Informe o deck que você jogou em ${date}.`)));
  }
  await recomputeDay(gameDayId);
  if (!clocks.some((c) => c.validatedAt) && t.day.validatedAt)
    await db.update(schema.gameDays).set({ validatedAt: null, validatedBy: null }).where(eq(schema.gameDays.id, gameDayId));

  await t.log("mesa.cancelar", `cancelou a mesa${playerIds.length ? ` (${playerIds.map((id) => t.names.get(id)?.split(" ")[0]).join(", ")})` : ""} e apagou os avisos dela`);

  let dayGone = false;
  const results = await db.select({ id: schema.results.id }).from(schema.results).where(eq(schema.results.gameDayId, gameDayId));
  if (!rest.length && !clocks.length && !results.length && (t.day.notes === "Aberto pela tela Jogar" || t.day.date <= todayIso())) {
    await purgeGameDay(gameDayId);
    dayGone = true;
  }

  t.done();
  for (const p of ["/leaderboard", "/jogadores", "/market-square", "/meus-jogos", "/minhas-estatisticas", "/retrospectiva", "/organizador/dias"]) revalidatePath(p);
  revalidatePath("/jogadores/[id]", "page");
  redirect(dayGone ? "/jogar" : `/organizador/dias/${gameDayId}`);
}

/**
 * Abre uma mesa na noite de hoje (cria o dia se ainda não existir) e leva para ela.
 * Todas as mesas da noite ficam no mesmo dia. Quem estava numa mesa que não começou passa para a nova,
 * então repetir o pedido depois de uma falha não deixa mesas soltas.
 */
export async function openTable(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const db = await getDb();
  const today = nightIso();
  const wanted = Number(formData.get("gameDayId"));
  const days = await db.select().from(schema.gameDays).where(eq(schema.gameDays.date, today)).orderBy(schema.gameDays.id);
  let day = days.find((d) => d.id === wanted);
  if (wanted && !day && player.isOrganizer) [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, wanted));
  day ??= days.find((d) => d.kind !== "torneio") ?? days[0];
  if (!day) {
    [day] = await db.insert(schema.gameDays).values({ date: today, notes: "Aberto pela tela Jogar" }).returning();
    await logAction(player.id, "dia.criar", `abriu o dia de jogo de ${shortDate(today)} pela tela Jogar`, day.id);
    await notifyOrganizers(`${player.name.split(" ")[0]} abriu uma mesa hoje e o dia de jogo de ${shortDate(today)} foi criado.`, `/organizador/dias/${day.id}`);
  }
  const dayId = day.id;
  const asked = [...new Set(formData.getAll("players").map(Number))].filter((id) => Number.isInteger(id) && id > 0).slice(0, MAX_SEATS);
  const active = asked.length
    ? await db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players).where(and(inArray(schema.players.id, asked), eq(schema.players.active, true)))
    : [];
  const names = new Map(active.map((p) => [p.id, p.name.split(" ")[0]]));
  const picked = asked.filter((id) => names.has(id));
  const rawCount = Number(formData.get("seatCount"));
  let seatCount = Number.isInteger(rawCount) && rawCount >= MIN_SEATS && rawCount <= MAX_SEATS ? Math.max(rawCount, picked.length) : picked.length >= MIN_SEATS ? picked.length : null;
  // Torneio da VEKN: só mesas de 4 ou 5 (regra 3.1.2).
  if (day.kind === "torneio" && seatCount != null && seatCount !== 4 && seatCount !== 5) seatCount = 5;
  const chosen = picked.slice(0, seatCount ?? MAX_SEATS);
  const order = chosen.length > 1 && (await seatingDrawOn()) ? shuffle(chosen) : chosen;
  const tournament = day.kind === "torneio";

  const opened = await db.transaction(async (tx) => {
    // Um pedido por vez neste dia: dois toques seguidos não criam duas mesas com o mesmo número.
    await tx.select({ id: schema.gameDays.id }).from(schema.gameDays).where(eq(schema.gameDays.id, dayId)).for("update");
    let seats = await tx.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, dayId));
    let clocks = await tx.select().from(schema.tableClocks).where(eq(schema.tableClocks.gameDayId, dayId));
    const clockOf = (r: number, n: number) => clocks.find((c) => c.round === r && c.tableNumber === n);
    const tableOf = (r: number, n: number) => seats.filter((s) => s.round === r && s.tableNumber === n);
    // Ainda jogando em outra mesa.
    for (const s of seats) {
      if (!order.includes(s.playerId) || s.outAt || s.vp != null) continue;
      const c = clockOf(s.round, s.tableNumber);
      if (c?.endedAt || notStarted(tableOf(s.round, s.tableNumber), c)) continue;
      return { error: `${names.get(s.playerId)} ainda está em jogo na ${s.round}ª partida, mesa ${s.tableNumber}. Encerre essa mesa antes de abrir outra.` };
    }
    if (!tournament) {
      for (const c of [...clocks]) {
        const ts = tableOf(c.round, c.tableNumber);
        // Mesa do sorteio do organizador (sem createdBy) fica como está.
        if (c.createdBy == null || !notStarted(ts, c)) continue;
        // A mesma mesa, pedida de novo: volta para ela.
        if (order.length && ts.length === order.length && ts.every((s) => order.includes(s.playerId))) return { round: c.round, tableNumber: c.tableNumber, again: true };
        const moving = ts.filter((s) => order.includes(s.playerId));
        if (!moving.length && !(ts.length === 0 && c.createdBy === player.id)) continue;
        if (moving.length) await tx.delete(schema.tableSeats).where(inArray(schema.tableSeats.id, moving.map((s) => s.id)));
        seats = seats.filter((s) => !moving.includes(s));
        if (moving.length === ts.length) {
          await tx.delete(schema.tableClocks).where(and(eq(schema.tableClocks.gameDayId, dayId), eq(schema.tableClocks.round, c.round), eq(schema.tableClocks.tableNumber, c.tableNumber)));
          clocks = clocks.filter((x) => x !== c);
        }
      }
    }
    const slot = nextSlot(seats, clocks, order);
    await tx.insert(schema.tableClocks).values({ gameDayId: dayId, ...slot, createdBy: player.id, seatCount });
    if (order.length) await tx.insert(schema.tableSeats).values(order.map((playerId, i) => ({ gameDayId: dayId, ...slot, seat: i + 1, playerId })));
    return { ...slot, again: false };
  });
  if ("error" in opened) return { error: opened.error };
  const { round, tableNumber, again } = opened;
  const href = `/mesa/${dayId}/${round}/${tableNumber}`;
  if (!again) {
    await Promise.all(
      order.map((id, i) => (id === player.id ? null : notify([id], `Você está na mesa ${tableNumber} de ${shortDate(day.date)}, no ${i + 1}º lugar.`, href))),
    );
    await logAction(
      player.id,
      "mesa.abrir",
      `${round}ª partida, mesa ${tableNumber}: abriu a mesa${order.length ? ` com ${order.map((id) => names.get(id)).join(", ")}` : ""}`,
      dayId,
    );
  }
  revalidatePath("/jogar");
  revalidatePath(`/organizador/dias/${dayId}`);
  redirect(href);
}

/** O jogador sentado confirma no celular o resultado da mesa encerrada. */
export async function confirmResult(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.locked || !t.clock?.endedAt) return;
  const mine = t.seats.find((s) => s.playerId === t.player.id);
  if (!mine) return;
  await t.db.update(schema.tableSeats).set({ confirmedAt: new Date(), contest: "" }).where(eq(schema.tableSeats.id, mine.id));
  await t.log("mesa.confirmar", "confirmou o resultado");
  t.done();
}

/** O jogador sentado contesta o resultado: o organizador recebe o motivo antes de validar. */
export async function contestResult(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || !t.clock?.endedAt) return;
  const mine = t.seats.find((s) => s.playerId === t.player.id);
  if (!mine) return;
  const reason = String(formData.get("reason") ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || "sem motivo informado";
  await t.db.update(schema.tableSeats).set({ confirmedAt: null, contest: reason }).where(eq(schema.tableSeats.id, mine.id));
  await t.log("mesa.contestar", `contestou o resultado: ${reason}`);
  await notifyOrganizers(`${t.player.name.split(" ")[0]} contestou o resultado da ${t.where}: ${reason}`, `/mesa/${t.gameDayId}/${t.round}/${t.tableNumber}`);
  t.done();
}

/** Chama um juiz para a mesa. Um chamado a cada 2 minutos por mesa. */
export async function callJudge(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.locked) return;
  const now = new Date();
  if (t.clock?.judgeCalledAt && now.getTime() - t.clock.judgeCalledAt.getTime() < 2 * 60_000) return t.done();
  const reason = String(formData.get("reason") ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
  await t.db
    .insert(schema.tableClocks)
    .values({ ...t.key, judgeCalledAt: now })
    .onConflictDoUpdate({ target: t.target, set: { judgeCalledAt: now } });
  await t.log("mesa.juiz", `chamou o juiz${reason ? `: ${reason}` : ""}`);
  // Organizador sentado nesta mesa não precisa do aviso: ele já está lá.
  const seated = new Set(t.seats.map((s) => s.playerId));
  const orgs = await t.db
    .select({ id: schema.players.id })
    .from(schema.players)
    .where(and(eq(schema.players.isOrganizer, true), eq(schema.players.active, true)));
  const to = orgs.map((o) => o.id).filter((id) => !seated.has(id) && id !== t.player.id);
  await notify(to.length ? to : orgs.map((o) => o.id), `Juiz chamado na ${t.where} por ${t.player.name.split(" ")[0]}${reason ? `: ${reason}` : "."}`, `/mesa/${t.gameDayId}/${t.round}/${t.tableNumber}`);
  t.done();
}

/** Faltam 10 minutos: avisa uma vez quem está sentado. Qualquer celular da mesa pode pedir; o servidor confere o tempo. */
export async function warnTime(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || !t.clock?.startedAt || t.clock.endedAt || t.clock.pausedAt || t.clock.timeWarnedAt) return;
  const left = clockRemaining(
    { durationMin: t.clock.durationMin, startedAt: t.clock.startedAt.getTime(), pausedAt: null, pausedMs: t.clock.pausedMs },
    Date.now(),
  );
  if (left > 10 * 60_000 + 5_000 || left <= 0) return;
  const claimed = await t.db
    .update(schema.tableClocks)
    .set({ timeWarnedAt: new Date() })
    .where(and(t.clockWhere, isNull(schema.tableClocks.timeWarnedAt)))
    .returning({ round: schema.tableClocks.round });
  if (!claimed.length) return;
  await notify(t.seats.filter((s) => s.outAt == null).map((s) => s.playerId), `Faltam 10 minutos na ${t.where}.`, `/mesa/${t.gameDayId}/${t.round}/${t.tableNumber}`);
}
