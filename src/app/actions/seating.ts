"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { notify } from "@/lib/notify";
import { parseDecimal } from "@/lib/ranking";
import { tableVpError, tableWinner } from "@/lib/seating";
import type { ActionState } from "./state";

type TablePayload = { seats: { playerId: number; roll: number | null }[] };

const paths = (dayId: number) => {
  revalidatePath(`/organizador/dias/${dayId}`);
  revalidatePath("/organizador/dias");
  revalidatePath("/market-square");
  revalidatePath("/leaderboard");
};

/** Refaz os totais do dia (mesas, VP e GW) a partir das mesas com VP lançado. O deck informado fica como está. */
async function recompute(gameDayId: number) {
  const db = await getDb();
  const seats = await db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, gameDayId));
  const byTable = new Map<string, typeof seats>();
  for (const s of seats) byTable.set(`${s.round}-${s.tableNumber}`, [...(byTable.get(`${s.round}-${s.tableNumber}`) ?? []), s]);
  const tot = new Map<number, { tables: number; vp: number; gw: number }>();
  for (const table of byTable.values()) {
    if (table.some((s) => s.vp == null)) continue; // mesa ainda sem resultado
    const winner = tableWinner(table);
    for (const s of table) {
      const t = tot.get(s.playerId) ?? { tables: 0, vp: 0, gw: 0 };
      t.tables += 1;
      t.vp += s.vp ?? 0;
      if (winner === s.playerId) t.gw += 1;
      tot.set(s.playerId, t);
    }
  }
  for (const [playerId, t] of tot) {
    await db
      .insert(schema.results)
      .values({ gameDayId, playerId, ...t })
      .onConflictDoUpdate({ target: [schema.results.gameDayId, schema.results.playerId], set: { ...t, updatedAt: new Date() } });
  }
}

/** Publica os lugares de uma partida da noite e avisa cada jogador da mesa e do lugar. */
export async function publishRound(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const round = Number(formData.get("round"));
  let tables: TablePayload[];
  try {
    tables = JSON.parse(String(formData.get("payload") ?? "[]"));
  } catch {
    return { error: "Não consegui ler o sorteio. Sorteie de novo." };
  }
  if (!gameDayId || !round || !Array.isArray(tables) || !tables.length) return { error: "Sorteie as mesas antes de publicar." };
  const ids = tables.flatMap((t) => t.seats.map((s) => Number(s.playerId)));
  if (new Set(ids).size !== ids.length) return { error: "Um jogador ficou em dois lugares. Sorteie de novo." };
  if (tables.some((t) => t.seats.length < 3 || t.seats.length > 6)) return { error: "Cada mesa precisa ter de 3 a 6 jogadores." };
  if (tables.some((t) => t.seats.some((s) => s.roll != null && (s.roll < 1 || s.roll > 30)))) return { error: "O d30 vai de 1 a 30." };

  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day) return { error: "Dia de jogo não encontrado." };
  await db.delete(schema.tableSeats).where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round)));
  await db.insert(schema.tableSeats).values(
    tables.flatMap((t, ti) =>
      t.seats.map((s, si) => ({ gameDayId, round, tableNumber: ti + 1, seat: si + 1, playerId: Number(s.playerId), roll: s.roll == null ? null : Math.round(s.roll) })),
    ),
  );
  for (const [ti, t] of tables.entries()) {
    for (const [si, s] of t.seats.entries()) {
      await notify([Number(s.playerId)], `${round}ª partida de ${shortDate(day.date)}: mesa ${ti + 1}, você é o ${si + 1}º jogador.`, `/mesa/${gameDayId}/${round}/${ti + 1}`);
    }
  }
  paths(gameDayId);
  return { message: `${round}ª partida publicada. Cada jogador recebeu a mesa e o lugar no sininho.` };
}

/** Lança o VP de cada lugar de uma mesa e refaz os totais do dia. */
export async function saveTableVp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const round = Number(formData.get("round"));
  const tableNumber = Number(formData.get("tableNumber"));
  const db = await getDb();
  const seats = await db
    .select()
    .from(schema.tableSeats)
    .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round), eq(schema.tableSeats.tableNumber, tableNumber)));
  if (!seats.length) return { error: "Mesa não encontrada." };
  const vps = seats.map((s) => {
    const raw = String(formData.get(`vp_${s.playerId}`) ?? "").trim();
    return raw === "" ? 0 : parseDecimal(raw);
  });
  const err = tableVpError(vps, seats.length);
  if (err) return { error: err };
  for (const [i, s] of seats.entries()) await db.update(schema.tableSeats).set({ vp: vps[i] }).where(eq(schema.tableSeats.id, s.id));
  await recompute(gameDayId);
  paths(gameDayId);
  const winner = tableWinner(seats.map((s, i) => ({ playerId: s.playerId, vp: vps[i] })));
  const players = await db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players).where(inArray(schema.players.id, seats.map((s) => s.playerId)));
  const name = players.find((p) => p.id === winner)?.name;
  return { message: name ? `Mesa salva. ${name} venceu a mesa.` : "Mesa salva. Ninguém venceu a mesa (precisa de 2 VP e ser o único no topo)." };
}

/** Apaga uma partida da noite (lugares e VP) e refaz os totais. */
export async function deleteRound(formData: FormData) {
  await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const round = Number(formData.get("round"));
  const db = await getDb();
  const seats = await db.select().from(schema.tableSeats).where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round)));
  await db.delete(schema.tableSeats).where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round)));
  // Quem só tinha resultado por esta partida perde a linha do dia; os outros têm os totais refeitos.
  const rest = await db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, gameDayId));
  const still = new Set(rest.filter((s) => s.vp != null).map((s) => s.playerId));
  const gone = [...new Set(seats.filter((s) => s.vp != null).map((s) => s.playerId))].filter((id) => !still.has(id));
  if (gone.length) await db.delete(schema.results).where(and(eq(schema.results.gameDayId, gameDayId), inArray(schema.results.playerId, gone)));
  await recompute(gameDayId);
  paths(gameDayId);
}

/** Lembra no sininho quem jogou e ainda não informou o deck do dia. */
export async function remindDecks(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day) return { error: "Dia de jogo não encontrado." };
  const rows = await db
    .select({ playerId: schema.results.playerId })
    .from(schema.results)
    .where(and(eq(schema.results.gameDayId, gameDayId), isNull(schema.results.deckVersionId)));
  if (!rows.length) return { message: "Todo mundo já informou o deck." };
  await notify(rows.map((r) => r.playerId), `Informe o deck que você jogou em ${shortDate(day.date)}.`, "/meus-jogos");
  return { message: rows.length === 1 ? "Lembrete enviado para 1 jogador." : `Lembrete enviado para ${rows.length} jogadores.` };
}

/** Avisa quem jogou que os resultados do dia saíram. */
export async function announceResults(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day) return { error: "Dia de jogo não encontrado." };
  const rows = await db.select({ playerId: schema.results.playerId }).from(schema.results).where(eq(schema.results.gameDayId, gameDayId));
  if (!rows.length) return { error: "Ainda não há resultados neste dia." };
  await notify(rows.map((r) => r.playerId), `Os resultados de ${shortDate(day.date)} saíram. Veja como ficou o leaderboard.`, "/leaderboard");
  return { message: `Aviso enviado para ${rows.length} jogadores.` };
}
