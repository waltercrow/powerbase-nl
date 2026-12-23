import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { archonEvents } from "@/lib/archon";
import { cryptInfo } from "@/lib/cardInfo";
import { deckText } from "@/lib/deckStats";
import { currentPlayer } from "@/lib/session";
import { topSeeds } from "@/lib/tournament";
import { loadTournament } from "@/lib/tournamentData";

/** Torneio no formato de eventos do Archon da VEKN, para o organizador importar lá sem redigitar. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentPlayer();
  if (!me?.isOrganizer) return new Response("Só o organizador baixa o torneio para o Archon.", { status: 403 });
  const t = await loadTournament(Number((await params).id));
  if (!t) return new Response("Torneio não encontrado.", { status: 404 });
  const { day, standings, people, absences } = t;
  const db = await getDb();
  const seats = await db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, day.id));
  // Deck de cada jogador: o entregue antes do torneio, senão o declarado na primeira mesa.
  const signups = await db.select().from(schema.eventSignups).where(eq(schema.eventSignups.gameDayId, day.id));
  const versionOf = new Map<number, number>();
  for (const s of signups) if (s.deckVersionId) versionOf.set(s.playerId, s.deckVersionId);
  for (const s of [...seats].sort((a, b) => a.round - b.round)) if (s.deckVersionId && !versionOf.has(s.playerId)) versionOf.set(s.playerId, s.deckVersionId);
  const ids = [...new Set(versionOf.values())];
  const versions = ids.length
    ? await db
        .select({ id: schema.deckVersions.id, cards: schema.deckVersions.cards, name: schema.decks.name })
        .from(schema.deckVersions)
        .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
        .where(inArray(schema.deckVersions.id, ids))
    : [];
  const byId = new Map(versions.map((v) => [v.id, v]));
  // Nome sem ambiguidade dos vampiros ("Theo Bell (G2 ADV)"), senão o Archon registra a versão errada.
  const info = await cryptInfo([...new Set(versions.flatMap((v) => v.cards.filter((c) => c.kind === "Crypt").map((c) => c.id)))]);
  const decks = new Map<number, string>();
  for (const [pid, vid] of versionOf) {
    const v = byId.get(vid);
    if (v) decks.set(pid, deckText(v.name, v.cards, info));
  }
  const out = archonEvents({
    dayId: day.id,
    name: day.tournamentName,
    veknEventId: day.veknEventId,
    date: day.date,
    players: [...people.entries()].map(([id, p]) => ({ id, name: p.name, veknId: p.veknId })),
    seats,
    finalRound: day.finalRound,
    drops: absences.filter((a) => a.kind === "desistiu"),
    decks,
    seeds: topSeeds(standings.filter((s) => s.rounds > 0), 5),
  });
  const slug = day.tournamentName.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "torneio";
  return new Response(JSON.stringify(out, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-${day.date}-archon.json"`,
      "Cache-Control": "no-store",
    },
  });
}
