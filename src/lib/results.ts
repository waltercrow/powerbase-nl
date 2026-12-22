import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { applyDeclaredDecks } from "./deckIntegrity";
import { tallyTables } from "./tally";

export { winnerOf } from "./tally";

/** Dia validado: os resultados estão no placar oficial e as mesas ficam congeladas até o organizador reabrir. */
export async function isDayValidated(gameDayId: number): Promise<boolean> {
  const db = await getDb();
  const [day] = await db.select({ v: schema.gameDays.validatedAt }).from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  return Boolean(day?.v);
}

export const LOCKED = "Este dia já foi validado e está no placar oficial. Para corrigir, use \"Reabrir para correção\" na seção Validar.";

/** Refaz os totais do dia (mesas, VP, GW e TP) a partir das mesas validadas. O deck informado fica como está. */
export async function recomputeDay(gameDayId: number) {
  const db = await getDb();
  const [seats, clocks] = await Promise.all([
    db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, gameDayId)),
    db.select().from(schema.tableClocks).where(eq(schema.tableClocks.gameDayId, gameDayId)),
  ]);
  // Só as mesas validadas pelo organizador contam no placar oficial.
  const tot = tallyTables(seats, clocks, true);
  for (const [playerId, t] of tot) {
    await db
      .insert(schema.results)
      .values({ gameDayId, playerId, ...t })
      .onConflictDoUpdate({ target: [schema.results.gameDayId, schema.results.playerId], set: { ...t, updatedAt: new Date() } });
  }
  // Quem sentou em mesa neste dia mas não tem mesa validada sai do placar do dia.
  const gone = [...new Set(seats.map((s) => s.playerId))].filter((id) => !tot.has(id));
  if (gone.length) await db.delete(schema.results).where(and(eq(schema.results.gameDayId, gameDayId), inArray(schema.results.playerId, gone)));
  await applyDeclaredDecks(gameDayId);
}

/** Mesas validadas de uma partida (ou de uma mesa só): não dá para apagar nem refazer o sorteio delas. */
export async function validatedTables(gameDayId: number, round: number, tableNumber?: number): Promise<number> {
  const db = await getDb();
  const rows = await db
    .select({ n: schema.tableClocks.tableNumber, v: schema.tableClocks.validatedAt })
    .from(schema.tableClocks)
    .where(and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, round)));
  return rows.filter((r) => r.v && (tableNumber == null || r.n === tableNumber)).length;
}

export const TABLE_LOCKED = "Esta mesa já foi validada e está no placar oficial. Para corrigir, reabra a mesa na tela dela.";
