import "server-only";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { TDeck } from "./tournamentMeta";

/**
 * Deck de cada jogador no torneio: o entregue antes; se não entregou, o declarado na primeira mesa;
 * se também não declarou, o informado no resultado do dia.
 */
export async function loadTournamentDecks(gameDayId: number): Promise<TDeck[]> {
  const db = await getDb();
  const [signups, seats, results] = await Promise.all([
    db.select().from(schema.eventSignups).where(eq(schema.eventSignups.gameDayId, gameDayId)),
    db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, gameDayId)),
    db.select().from(schema.results).where(eq(schema.results.gameDayId, gameDayId)),
  ]);
  const versionOf = new Map<number, number>();
  for (const s of signups) if (s.deckVersionId) versionOf.set(s.playerId, s.deckVersionId);
  for (const s of [...seats].sort((a, b) => a.round - b.round)) if (s.deckVersionId && !versionOf.has(s.playerId)) versionOf.set(s.playerId, s.deckVersionId);
  for (const r of results) if (r.deckVersionId && !versionOf.has(r.playerId)) versionOf.set(r.playerId, r.deckVersionId);
  const ids = [...new Set(versionOf.values())];
  if (!ids.length) return [];
  const rows = await db
    .select({ versionId: schema.deckVersions.id, cards: schema.deckVersions.cards, deckId: schema.decks.id, name: schema.decks.name, archetype: schema.decks.archetype, isPrivate: schema.decks.isPrivate })
    .from(schema.deckVersions)
    .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
    .where(inArray(schema.deckVersions.id, ids));
  const byId = new Map(rows.map((r) => [r.versionId, r]));
  const out: TDeck[] = [];
  for (const [playerId, vid] of versionOf) {
    const r = byId.get(vid);
    if (r) out.push({ playerId, ...r });
  }
  return out;
}
