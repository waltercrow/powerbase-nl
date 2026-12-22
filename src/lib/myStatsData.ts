import "server-only";
import { and, eq, gte, inArray, lte, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Period } from "./period";
import { official } from "./queries";
import { winnerOf } from "./results";
import type { MyDay, MyTable } from "./myStats";

/** Dias e mesas do jogador no período (só dias validados), com os arquétipos dos oponentes de cada mesa. */
export async function loadMyStats(playerId: number, period: Period) {
  const db = await getDb();
  const conds: SQL[] = [eq(schema.results.playerId, playerId), official()];
  if (period.from) conds.push(gte(schema.gameDays.date, period.from));
  if (period.to) conds.push(lte(schema.gameDays.date, period.to));
  const days: MyDay[] = (
    await db
      .select({
        gameDayId: schema.results.gameDayId,
        date: schema.gameDays.date,
        tables: schema.results.tables,
        vp: schema.results.vp,
        gw: schema.results.gw,
        tp: schema.results.tp,
        deckId: schema.decks.id,
        deckName: schema.decks.name,
        archetype: schema.decks.archetype,
      })
      .from(schema.results)
      .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.results.gameDayId))
      .leftJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
      .leftJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(and(...conds))
  ).map((d) => ({ ...d, date: String(d.date) }));

  const dayIds = days.map((d) => d.gameDayId);
  const players = await db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players);
  const names = new Map(players.map((p) => [p.id, p.name]));
  if (!dayIds.length) return { days, tables: [] as MyTable[], names };

  const [seats, clocks, results] = await Promise.all([
    db.select().from(schema.tableSeats).where(inArray(schema.tableSeats.gameDayId, dayIds)),
    db.select().from(schema.tableClocks).where(inArray(schema.tableClocks.gameDayId, dayIds)),
    db
      .select({ gameDayId: schema.results.gameDayId, playerId: schema.results.playerId, archetype: schema.decks.archetype })
      .from(schema.results)
      .leftJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
      .leftJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(inArray(schema.results.gameDayId, dayIds)),
  ]);
  const archOf = new Map(results.map((r) => [`${r.gameDayId}-${r.playerId}`, r.archetype]));
  const dayOf = new Map(days.map((d) => [d.gameDayId, d]));
  const tables: MyTable[] = [];
  for (const mine of seats.filter((s) => s.playerId === playerId)) {
    const ts = seats.filter((s) => s.gameDayId === mine.gameDayId && s.round === mine.round && s.tableNumber === mine.tableNumber);
    if (ts.some((s) => s.vp == null)) continue;
    const clock = clocks.find((c) => c.gameDayId === mine.gameDayId && c.round === mine.round && c.tableNumber === mine.tableNumber);
    if (!clock?.validatedAt) continue; // só mesas do placar oficial
    const day = dayOf.get(mine.gameDayId)!;
    // Minutos de jogo num instante: desde o começo do relógio, descontando as pausas.
    const at = (d: Date | null | undefined) => (d && clock?.startedAt ? Math.max(0, Math.round((d.getTime() - clock.startedAt.getTime() - (clock.pausedMs ?? 0)) / 60000)) : null);
    const minutesAlive = at(mine.outAt);
    const myOusts = ts.filter((s) => s.oustedBy === playerId && s.outAt).map((s) => s.outAt!.getTime());
    const firstVpMin = myOusts.length ? at(new Date(Math.min(...myOusts))) : null;
    const tableMin = at(clock?.endedAt);
    tables.push({
      gameDayId: mine.gameDayId,
      date: day.date,
      round: mine.round,
      winMethod: clock?.winMethod ?? null,
      seat: mine.seat,
      size: ts.length,
      vp: mine.vp ?? 0,
      won: winnerOf(ts, clock?.championId) === playerId,
      minutesAlive,
      firstVpMin,
      tableMin,
      ousted: mine.outAt != null,
      oustedBy: mine.oustedBy,
      ousts: ts.filter((s) => s.oustedBy === playerId).map((s) => s.playerId),
      deckId: day.deckId,
      deckName: day.deckName,
      opponents: ts.filter((s) => s.playerId !== playerId).map((s) => ({ playerId: s.playerId, archetype: archOf.get(`${s.gameDayId}-${s.playerId}`) ?? null })),
    });
  }
  return { days, tables, names };
}
