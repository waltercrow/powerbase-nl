import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { tablePoints, tableWinner } from "./seating";

/** Vencedor da mesa: o campeão declarado, se houver; senão quem tem mais VP, com pelo menos 2. */
export function winnerOf(seats: { playerId: number; vp: number | null }[], championId?: number | null): number | null {
  if (championId != null && seats.some((s) => s.playerId === championId)) return championId;
  return tableWinner(seats);
}

/** Refaz os totais do dia (mesas, VP e GW) a partir das mesas com VP lançado. O deck informado fica como está. */
/** Dia validado: os resultados estão no placar oficial e as mesas ficam congeladas até o organizador reabrir. */
export async function isDayValidated(gameDayId: number): Promise<boolean> {
  const db = await getDb();
  const [day] = await db.select({ v: schema.gameDays.validatedAt }).from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  return Boolean(day?.v);
}

export const LOCKED = "Este dia já foi validado e está no placar oficial. Para corrigir, use \"Reabrir para correção\" na seção Validar.";

export async function recomputeDay(gameDayId: number) {
  const db = await getDb();
  const [seats, clocks] = await Promise.all([
    db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, gameDayId)),
    db.select().from(schema.tableClocks).where(eq(schema.tableClocks.gameDayId, gameDayId)),
  ]);
  const champ = new Map(clocks.map((c) => [`${c.round}-${c.tableNumber}`, c.championId]));
  const byTable = new Map<string, typeof seats>();
  for (const s of seats) byTable.set(`${s.round}-${s.tableNumber}`, [...(byTable.get(`${s.round}-${s.tableNumber}`) ?? []), s]);
  const tot = new Map<number, { tables: number; vp: number; gw: number; tp: number }>();
  for (const [key, table] of byTable) {
    if (table.some((s) => s.vp == null)) continue; // mesa ainda sem resultado
    const winner = winnerOf(table, champ.get(key));
    const tps = tablePoints(table);
    for (const s of table) {
      const t = tot.get(s.playerId) ?? { tables: 0, vp: 0, gw: 0, tp: 0 };
      t.tp += tps.get(s.playerId) ?? 0;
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
