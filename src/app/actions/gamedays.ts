"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { purgeGameDay } from "@/lib/purgeDay";
import { requireOrganizer } from "@/lib/auth";
import { parseDecimal, validateResult } from "@/lib/ranking";
import { LOCKED, isDayValidated } from "@/lib/results";
import type { ActionState } from "./state";

export async function createGameDay(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const date = String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Informe a data do dia de jogo." };
  const location = String(formData.get("location") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const kind = formData.get("kind") === "torneio" ? "torneio" : "jogo";
  const tournamentName = String(formData.get("tournamentName") ?? "").trim().slice(0, 120);
  if (kind === "torneio" && !tournamentName) return { error: "Dê um nome ao torneio." };
  const winnerPrize = String(formData.get("winnerPrize") ?? "").trim().slice(0, 300);
  const participantPrize = String(formData.get("participantPrize") ?? "").trim().slice(0, 300);
  const multiDeck = formData.get("multiDeck") === "on";
  const plannedRounds = Math.min(10, Math.max(2, Number(formData.get("plannedRounds")) || 3));
  const db = await getDb();
  const [day] = await db
    .insert(schema.gameDays)
    .values({ date, location, notes, kind, tournamentName, ...(kind === "torneio" ? { winnerPrize, participantPrize, multiDeck, plannedRounds } : {}) })
    .returning();
  await logAction(
    me.id,
    "dia.criar",
    `criou ${kind === "torneio" ? `o torneio "${tournamentName}"` : "o dia de jogo"} de ${date.split("-").reverse().join("/")}${location ? ` em ${location}` : ""}`,
    day.id,
  );
  redirect(`/organizador/dias/${day.id}`);
}

export async function updateGameDay(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  const date = String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Data inválida." };
  const db = await getDb();
  await db
    .update(schema.gameDays)
    .set({ date, location: String(formData.get("location") ?? "").trim(), notes: String(formData.get("notes") ?? "").trim() })
    .where(eq(schema.gameDays.id, id));
  await logAction(me.id, "dia.editar", `editou o dia de jogo (${date.split("-").reverse().join("/")})`, id);
  revalidatePath(`/organizador/dias/${id}`);
  return { message: "Dia de jogo salvo." };
}

/** Ajustes do torneio: nome, ID do evento na VEKN, rodadas, sorteio de lugares e qual rodada é a final. */
export async function updateTournament(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  const kind = formData.get("kind") === "torneio" ? "torneio" : "jogo";
  const tournamentName = String(formData.get("tournamentName") ?? "").trim().slice(0, 120);
  if (kind === "torneio" && !tournamentName) return { error: "Dê um nome ao torneio." };
  const veknEventId = String(formData.get("veknEventId") ?? "").trim().slice(0, 20);
  if (veknEventId && !/^\d+$/.test(veknEventId)) return { error: "O ID do evento na VEKN tem só números." };
  // VEKN: pelo menos 3 rodadas contando a final (3.1), então no mínimo 2 preliminares.
  const plannedRounds = Math.min(10, Math.max(2, Number(formData.get("plannedRounds")) || 3));
  const winnerPrize = String(formData.get("winnerPrize") ?? "").trim().slice(0, 300);
  const participantPrize = String(formData.get("participantPrize") ?? "").trim().slice(0, 300);
  const multiDeck = formData.get("multiDeck") === "on";
  const fr = String(formData.get("finalRound") ?? "");
  const finalRound = fr ? Number(fr) : null;
  const seatingDraw = formData.get("seatingDraw") === "on";
  const db = await getDb();
  await db
    .update(schema.gameDays)
    .set({
      kind,
      tournamentName,
      veknEventId,
      plannedRounds,
      finalRound: Number.isInteger(finalRound) ? finalRound : null,
      seatingDraw,
      ...(formData.has("winnerPrize") ? { winnerPrize, participantPrize, multiDeck } : {}),
    })
    .where(eq(schema.gameDays.id, id));
  await logAction(
    me.id,
    "torneio.editar",
    kind === "torneio"
      ? `ajustou o torneio "${tournamentName}" (${plannedRounds} rodadas, sorteio de lugares ${seatingDraw ? "ligado" : "desligado"}${finalRound ? `, final na rodada ${finalRound}` : ""})`
      : "voltou o dia para dia de jogo comum",
    id,
  );
  revalidatePath(`/organizador/dias/${id}`);
  revalidatePath(`/torneios/${id}`);
  return { message: "Torneio salvo." };
}

export async function deleteGameDay(formData: FormData) {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  if (formData.get("confirm") !== "on") redirect(`/organizador/dias/${id}`);
  const gone = await purgeGameDay(id);
  if (gone) await logAction(me.id, "dia.apagar", `apagou o dia de jogo de ${gone.date.split("-").reverse().join("/")} de tudo: placar, calendário e avisos`);
  redirect("/organizador/dias");
}

/**
 * Salva os resultados do dia: para cada jogador, mesas, VP e GW.
 * Linha com mesas em branco remove o resultado do jogador naquele dia.
 */
export async function saveResults(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  if (await isDayValidated(gameDayId)) return { error: LOCKED };
  const db = await getDb();
  const players = await db.select().from(schema.players);
  const nameOf = new Map(players.map((p) => [p.id, p.name]));

  const upserts: { playerId: number; tables: number; vp: number; gw: number }[] = [];
  const removals: number[] = [];
  const errors: string[] = [];

  for (const p of players) {
    const tablesRaw = formData.get(`tables_${p.id}`);
    if (tablesRaw === null) continue; // jogador não estava no formulário
    if (String(tablesRaw).trim() === "" || String(tablesRaw).trim() === "0") {
      removals.push(p.id);
      continue;
    }
    const tables = parseDecimal(tablesRaw);
    const vp = parseDecimal(formData.get(`vp_${p.id}`) || "0");
    const gw = parseDecimal(formData.get(`gw_${p.id}`) || "0");
    const err = validateResult({ tables, vp, gw });
    if (err) errors.push(`${nameOf.get(p.id)}: ${err}`);
    else upserts.push({ playerId: p.id, tables, vp, gw });
  }

  if (errors.length) return { errors };

  for (const r of upserts) {
    await db
      .insert(schema.results)
      .values({ gameDayId, ...r })
      .onConflictDoUpdate({
        target: [schema.results.gameDayId, schema.results.playerId],
        set: { tables: r.tables, vp: r.vp, gw: r.gw, updatedAt: new Date() },
      });
  }
  if (removals.length) {
    await db
      .delete(schema.results)
      .where(and(eq(schema.results.gameDayId, gameDayId), inArray(schema.results.playerId, removals)));
  }
  await logAction(
    me.id,
    "dia.resultados",
    `salvou os totais do dia à mão: ${upserts.map((r) => `${nameOf.get(r.playerId)?.split(" ")[0]} ${r.tables} mesas, ${String(r.vp).replace(".", ",")} VP, ${r.gw} GW`).join("; ") || "nenhum"}${removals.length ? `; tirou ${removals.map((id) => nameOf.get(id)).join(", ")}` : ""}`,
    gameDayId,
  );
  revalidatePath(`/organizador/dias/${gameDayId}`);
  revalidatePath("/leaderboard");
  return { message: `Resultados salvos: ${upserts.length} jogador(es).` };
}

/** Torneio: marca quem faltou à rodada (15 minutos de atraso) ou desistiu do torneio. Conta como derrota na rodada (regras 3.1.4 e 3.3). */
export async function setAbsence(formData: FormData) {
  const me = await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const round = Number(formData.get("round"));
  const playerId = Number(formData.get("playerId"));
  const kind = String(formData.get("kind") ?? "");
  if (!gameDayId || !round || !playerId) return;
  const db = await getDb();
  const [player] = await db.select({ name: schema.players.name }).from(schema.players).where(eq(schema.players.id, playerId));
  const where = and(eq(schema.tournamentAbsences.gameDayId, gameDayId), eq(schema.tournamentAbsences.round, round), eq(schema.tournamentAbsences.playerId, playerId));
  if (kind === "ausente" || kind === "desistiu") {
    await db.insert(schema.tournamentAbsences).values({ gameDayId, round, playerId, kind }).onConflictDoUpdate({ target: [schema.tournamentAbsences.gameDayId, schema.tournamentAbsences.round, schema.tournamentAbsences.playerId], set: { kind } });
    await logAction(me.id, "torneio.ausencia", `marcou ${player?.name ?? "?"} como ${kind === "ausente" ? "ausente" : "desistente"} na ${round}ª rodada (derrota)`, gameDayId);
  } else {
    await db.delete(schema.tournamentAbsences).where(where);
    await logAction(me.id, "torneio.ausencia", `tirou a ausência de ${player?.name ?? "?"} na ${round}ª rodada`, gameDayId);
  }
  revalidatePath(`/organizador/dias/${gameDayId}`);
  revalidatePath(`/torneios/${gameDayId}`);
}
