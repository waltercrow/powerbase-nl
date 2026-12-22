import "server-only";
import { and, eq, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { SABBAT_AWARDS } from "./retroBlock";

/** Tudo do bloco da retrospectiva de um ano: números, momentos, galeria, diário, votos, lugares e cápsula. */
export async function loadRetroBlock(year: number) {
  const db = await getDb();
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const days = await db.select().from(schema.gameDays).where(and(gte(schema.gameDays.date, from), lte(schema.gameDays.date, to)));
  const dayIds = days.map((d) => d.id);
  const dateOf = new Map(days.map((d) => [d.id, d.date]));
  const [clocks, seats, results, players, decks, moments, photos, notes, votes, predictions] = await Promise.all([
    dayIds.length ? db.select().from(schema.tableClocks).where(and(inArray(schema.tableClocks.gameDayId, dayIds), isNotNull(schema.tableClocks.validatedAt))) : [],
    dayIds.length ? db.select().from(schema.tableSeats).where(inArray(schema.tableSeats.gameDayId, dayIds)) : [],
    dayIds.length
      ? db
          .select({ playerId: schema.results.playerId, cards: schema.deckVersions.cards })
          .from(schema.results)
          .innerJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
          .where(inArray(schema.results.gameDayId, dayIds))
      : [],
    db.select({ id: schema.players.id, name: schema.players.name, clan: schema.players.favoriteClan }).from(schema.players),
    db.select({ id: schema.decks.id, name: schema.decks.name, playerId: schema.decks.playerId }).from(schema.decks),
    db.select().from(schema.moments).where(eq(schema.moments.year, year)),
    dayIds.length ? db.select().from(schema.dayPhotos).where(inArray(schema.dayPhotos.gameDayId, dayIds)) : [],
    dayIds.length ? db.select().from(schema.tableNotes).where(inArray(schema.tableNotes.gameDayId, dayIds)) : [],
    db.select().from(schema.retroVotes).where(eq(schema.retroVotes.year, year)),
    db.select().from(schema.predictions).where(eq(schema.predictions.year, year)),
  ]);
  const nameOf = new Map(players.map((p) => [p.id, p.name]));

  // Números do ano
  const validated = new Set(clocks.map((c) => `${c.gameDayId}-${c.round}-${c.tableNumber}`));
  const vSeats = seats.filter((s) => validated.has(`${s.gameDayId}-${s.round}-${s.tableNumber}`));
  const minutes = clocks.reduce((n, c) => (c.startedAt && c.endedAt ? n + Math.max(0, (c.endedAt.getTime() - c.startedAt.getTime() - c.pausedMs) / 60000) : n), 0);
  const ousts = vSeats.filter((s) => s.outAt).length;
  const cardCount = new Map<string, number>();
  for (const r of results) for (const c of r.cards) if (c.kind === "Library") cardCount.set(c.name, (cardCount.get(c.name) ?? 0) + c.count);
  const cardOfYear = [...cardCount.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  const who = new Set(vSeats.map((s) => s.playerId));
  const clans = new Map<string, number>();
  for (const id of who) {
    const c = players.find((p) => p.id === id)?.clan;
    if (c) clans.set(c, (clans.get(c) ?? 0) + 1);
  }
  const clanOfYear = [...clans.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;

  // Prêmios do Sabá: mais votado em cada categoria
  const sabbat = SABBAT_AWARDS.map((c) => {
    const tally = new Map<string, { n: number; notes: string[] }>();
    for (const v of votes.filter((x) => x.category === c.key)) {
      const key = c.pick === "card" ? v.choice.trim().toLowerCase() : v.choice;
      const t = tally.get(key) ?? { n: 0, notes: [] };
      t.n += 1;
      if (v.note) t.notes.push(v.note);
      tally.set(key, t);
    }
    const top = [...tally.entries()].sort((a, b) => b[1].n - a[1].n)[0];
    let winner: string | null = null;
    if (top) {
      if (c.pick === "player") winner = nameOf.get(Number(top[0])) ?? "?";
      else if (c.pick === "deck") {
        const d = decks.find((x) => x.id === Number(top[0]));
        winner = d ? `${d.name} (${nameOf.get(d.playerId)?.split(" ")[0] ?? "?"})` : "?";
      } else winner = votes.find((v) => v.category === c.key && v.choice.trim().toLowerCase() === top[0])?.choice ?? top[0];
    }
    return { ...c, winner, votes: top?.[1].n ?? 0, total: votes.filter((x) => x.category === c.key).length, notes: top?.[1].notes ?? [] };
  });

  // Mapa das noites: onde o grupo jogou
  const places = new Map<string, { nights: number; first: string; last: string }>();
  for (const d of days) {
    const k = d.location.trim() || "Local não informado";
    const p = places.get(k) ?? { nights: 0, first: d.date, last: d.date };
    p.nights += 1;
    if (d.date < p.first) p.first = d.date;
    if (d.date > p.last) p.last = d.date;
    places.set(k, p);
  }

  return {
    numbers: { nights: days.length, tables: clocks.length, hours: Math.round(minutes / 60), ousts, players: who.size, cardOfYear, clanOfYear },
    moments: moments.sort((a, b) => a.date.localeCompare(b.date)),
    photos: photos.map((p) => ({ ...p, date: dateOf.get(p.gameDayId) ?? "" })).sort((a, b) => a.date.localeCompare(b.date)),
    notes: notes.map((n) => ({ ...n, name: nameOf.get(n.playerId) ?? "?", date: dateOf.get(n.gameDayId) ?? "" })).sort((a, b) => a.date.localeCompare(b.date)),
    sabbat,
    places: [...places.entries()].sort((a, b) => b[1].nights - a[1].nights),
    predictions: predictions.map((p) => ({ ...p, name: nameOf.get(p.playerId) ?? "?" })),
  };
}
