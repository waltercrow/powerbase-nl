"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { logAction } from "@/lib/audit";
import { notifyOrganizers } from "@/lib/notify";
import { recomputeDay } from "@/lib/results";
import { currentPredator, finalVps, type LiveSeat } from "@/lib/seating";

const DURATIONS = [60, 90, 105, 120, 150];

/** Lê a mesa e confere se quem pediu pode mexer nela: o organizador ou quem está sentado nela. */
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
    db.select({ validatedAt: schema.gameDays.validatedAt }).from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId)),
  ]);
  if (!seats.length) return null;
  // Dia já validado: a mesa fica congelada até o organizador reabrir o dia.
  if (day?.validatedAt) return null;
  if (!player.isOrganizer && !seats.some((s) => s.playerId === player.id)) return null;
  const names = new Map(
    (await db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players)).map((p) => [p.id, p.name]),
  );
  const where = `${round}ª partida, mesa ${tableNumber}`;
  /** Registra quem fez o quê nesta mesa. */
  const log = (action: string, text: string) => logAction(player.id, action, `${where}: ${text}`, gameDayId);
  const done = () => {
    revalidatePath(`/mesa/${gameDayId}/${round}/${tableNumber}`);
    revalidatePath(`/mesa/${gameDayId}/${round}`);
    revalidatePath(`/organizador/dias/${gameDayId}`);
  };
  return { db, player, gameDayId, round, tableNumber, seats, clock, clockWhere, done, names, log };
}

type Table = NonNullable<Awaited<ReturnType<typeof loadTable>>>;

const live = (seats: Table["seats"]): LiveSeat[] =>
  seats.map((s) => ({ seat: s.seat, playerId: s.playerId, outAt: s.outAt?.getTime() ?? null, oustedBy: s.oustedBy }));

/** Fecha a mesa: grava o VP final de cada lugar, o campeão e para o relógio. */
async function closeTable(t: Table, seats: LiveSeat[], championId: number | null, now: Date) {
  const vps = finalVps(seats);
  for (const s of t.seats) await t.db.update(schema.tableSeats).set({ vp: vps.get(s.playerId) ?? 0 }).where(eq(schema.tableSeats.id, s.id));
  const key = { gameDayId: t.gameDayId, round: t.round, tableNumber: t.tableNumber };
  const pausedAt = t.clock?.startedAt && !t.clock.pausedAt ? now : (t.clock?.pausedAt ?? null);
  await t.db
    .insert(schema.tableClocks)
    .values({ ...key, championId, endedAt: now, pausedAt })
    .onConflictDoUpdate({ target: [schema.tableClocks.gameDayId, schema.tableClocks.round, schema.tableClocks.tableNumber], set: { championId, endedAt: now, pausedAt } });
  await recomputeDay(t.gameDayId);
  const all = await t.db.select({ vp: schema.tableSeats.vp }).from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, t.gameDayId));
  if (all.length && all.every((s) => s.vp != null))
    await notifyOrganizers("Todas as mesas do dia foram encerradas. Confira a parcial e valide para publicar no placar oficial.", `/organizador/dias/${t.gameDayId}#validar`);
  revalidatePath(`/mesa/${t.gameDayId}`);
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
  const base = { gameDayId: t.gameDayId, round: t.round, tableNumber: t.tableNumber };
  const target = [schema.tableClocks.gameDayId, schema.tableClocks.round, schema.tableClocks.tableNumber];
  if (clock?.endedAt) return t.done();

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
    await db.insert(schema.tableClocks).values({ ...base, durationMin: min }).onConflictDoUpdate({ target, set: { durationMin: min } });
  }
  t.done();
}

/** Elimina um jogador: guarda a hora e dá 1 VP ao predador dele. Se sobrar um só, ele ganha +1 VP e é o campeão. */
export async function eliminatePlayer(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.clock?.endedAt) return;
  const playerId = Number(formData.get("playerId"));
  const seat = t.seats.find((s) => s.playerId === playerId);
  if (!seat || seat.outAt) return t.done();
  const seats = live(t.seats);
  const predator = currentPredator(seats, playerId);
  const now = new Date();
  await t.db.update(schema.tableSeats).set({ outAt: now, oustedBy: predator }).where(eq(schema.tableSeats.id, seat.id));
  await t.log("mesa.eliminar", `eliminou ${t.names.get(playerId)} (VP para ${predator ? t.names.get(predator) : "ninguém"})`);
  const after = seats.map((s) => (s.playerId === playerId ? { ...s, outAt: now.getTime(), oustedBy: predator } : s));
  const alive = after.filter((s) => s.outAt == null);
  if (alive.length === 1) {
    await closeTable(t, after, alive[0].playerId, now);
    await t.log("mesa.encerrar", `${t.names.get(alive[0].playerId)} ficou por último e foi declarado campeão`);
  }
  t.done();
}

/** Desfaz uma eliminação feita por engano. */
export async function undoElimination(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.clock?.endedAt) return;
  const seat = t.seats.find((s) => s.playerId === Number(formData.get("playerId")));
  if (!seat) return;
  await t.db.update(schema.tableSeats).set({ outAt: null, oustedBy: null }).where(eq(schema.tableSeats.id, seat.id));
  await t.log("mesa.desfazer", `desfez a eliminação de ${t.names.get(seat.playerId)}`);
  t.done();
}

/** Encerra a mesa e declara o campeão (tempo esgotado ou decisão de parar antes). Quem ainda está jogando ganha ½ VP. */
export async function declareChampion(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || t.clock?.endedAt) return;
  const raw = String(formData.get("championId") ?? "");
  const championId = raw && t.seats.some((s) => s.playerId === Number(raw)) ? Number(raw) : null;
  await closeTable(t, live(t.seats), championId, new Date());
  await t.log("mesa.encerrar", `encerrou a mesa${championId ? ` e declarou ${t.names.get(championId)} campeão` : " sem campeão declarado"}`);
  t.done();
}

/** Reabre uma mesa encerrada (só o organizador): tira o VP e o campeão, mantém as eliminações. */
export async function reopenTable(formData: FormData) {
  const t = await loadTable(formData);
  if (!t || !t.player.isOrganizer || !t.clock?.endedAt) return;
  for (const s of t.seats) await t.db.update(schema.tableSeats).set({ vp: null }).where(eq(schema.tableSeats.id, s.id));
  await t.db.update(schema.tableClocks).set({ endedAt: null, championId: null }).where(t.clockWhere);
  await recomputeDay(t.gameDayId);
  await t.log("mesa.reabrir", "reabriu a mesa");
  t.done();
}
