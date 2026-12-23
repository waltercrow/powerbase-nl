import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { longDate } from "@/lib/dates";
import { loadTournament } from "@/lib/tournamentData";
import { loadTournamentDecks } from "@/lib/tournamentDecks";

export const metadata = { title: "Decks campeões · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Arquivo de decks campeões do NL, no espírito do TWD: o deck que venceu cada torneio. */
export default async function CampeoesPage() {
  await requirePlayer();
  const db = await getDb();
  const days = await db.select({ id: schema.gameDays.id }).from(schema.gameDays).where(eq(schema.gameDays.kind, "torneio")).orderBy(desc(schema.gameDays.date));
  const rows = [];
  for (const d of days) {
    const t = await loadTournament(d.id);
    if (!t?.finished) continue;
    const winner = t.standings.find((s) => s.winner) ?? t.standings[0];
    if (!winner) continue;
    const deck = (await loadTournamentDecks(d.id)).find((x) => x.playerId === winner.playerId);
    const crypt = deck?.cards.filter((c) => c.kind === "Crypt").reduce((n, c) => n + c.count, 0) ?? 0;
    const library = deck?.cards.filter((c) => c.kind === "Library").reduce((n, c) => n + c.count, 0) ?? 0;
    rows.push({ day: t.day, players: t.standings.filter((s) => s.rounds > 0).length, winnerId: winner.playerId, winner: t.people.get(winner.playerId)?.name ?? "?", deck, crypt, library });
  }
  return (
    <>
      <h1>Decks campeões</h1>
      <p className="muted">O deck que venceu cada torneio do NL. As listas abrem depois do fim do torneio; lista privada mostra só o nome.</p>
      {rows.length === 0 ? (
        <p className="card">Nenhum torneio terminado ainda.</p>
      ) : (
        <ul className="tw-list">
          {rows.map((r) => (
            <li key={r.day.id} className="card">
              <small className="faint">
                <Link href={`/torneios/${r.day.id}`}>{r.day.tournamentName}</Link> · {longDate(r.day.date)} · {r.players} jogadores
              </small>
              <h3>
                {r.deck ? (r.deck.isPrivate ? r.deck.name : <Link href={`/jogadores/${r.winnerId}?deck=${r.deck.deckId}`}>{r.deck.name}</Link>) : "Deck não informado"}
              </h3>
              <p>
                <b>{r.winner}</b>
                {r.deck?.archetype && <> · {r.deck.archetype}</>}
                {r.deck && <span className="faint"> · cripta {r.crypt}, biblioteca {r.library}</span>}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
