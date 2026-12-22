import "server-only";
import { eq, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { rateTables, type RatedTable, type RatingPoint } from "./deckStrength";
import { winnerOf } from "./tally";

export type DeckRating = { rating: number; history: RatingPoint[]; tables: number };

/** Força de cada deck (pela id do deck), calculada sobre todas as mesas validadas. */
export async function loadDeckRatings(): Promise<Map<number, DeckRating>> {
  const db = await getDb();
  const [seats, clocks, days, results] = await Promise.all([
    db.select().from(schema.tableSeats),
    db.select().from(schema.tableClocks).where(isNotNull(schema.tableClocks.validatedAt)),
    db.select({ id: schema.gameDays.id, date: schema.gameDays.date }).from(schema.gameDays),
    db
      .select({ gameDayId: schema.results.gameDayId, playerId: schema.results.playerId, deckId: schema.deckVersions.deckId })
      .from(schema.results)
      .innerJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId)),
  ]);
  const dateOf = new Map(days.map((d) => [d.id, d.date]));
  const deckOf = new Map(results.map((r) => [`${r.gameDayId}-${r.playerId}`, r.deckId]));
  const tables: RatedTable[] = [];
  for (const c of clocks) {
    const ts = seats.filter((s) => s.gameDayId === c.gameDayId && s.round === c.round && s.tableNumber === c.tableNumber);
    if (ts.length < 2 || ts.some((s) => s.vp == null)) continue;
    const winner = winnerOf(ts, c.championId);
    tables.push({
      date: dateOf.get(c.gameDayId) ?? "",
      round: c.round,
      tableNumber: c.tableNumber,
      seats: ts.map((s) => {
        const deck = deckOf.get(`${s.gameDayId}-${s.playerId}`);
        return { key: deck ? `d${deck}` : `p${s.playerId}`, vp: s.vp ?? 0, won: winner === s.playerId };
      }),
    });
  }
  const { rating, history } = rateTables(tables);
  const out = new Map<number, DeckRating>();
  for (const [key, r] of rating) {
    if (!key.startsWith("d")) continue;
    const h = history.get(key) ?? [];
    out.set(Number(key.slice(1)), { rating: r, history: h, tables: h.length });
  }
  return out;
}
