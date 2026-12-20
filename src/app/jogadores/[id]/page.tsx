import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DeckList } from "@/components/DeckList";
import { inPeriod, parsePeriod } from "@/lib/period";
import { playerDecks, playerHistory, resultRowsForPeriod } from "@/lib/queries";
import { computeStandings } from "@/lib/ranking";

const fmt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default async function PlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const { id } = await params;
  const period = parsePeriod((await searchParams).periodo);
  const db = await getDb();
  const [player] = await db.select().from(schema.players).where(eq(schema.players.id, Number(id)));
  if (!player || !player.active) notFound();

  const [history, decks, rows] = await Promise.all([playerHistory(player.id), playerDecks(player.id), resultRowsForPeriod(period)]);
  const standing = computeStandings(rows).find((s) => s.playerId === player.id);
  const periodHistory = history.filter((h) => inPeriod(h.date, period));
  const usedVersionIds = new Set(periodHistory.map((h) => h.deckVersionId).filter(Boolean));

  return (
    <>
      <p className="muted"><Link href={`/leaderboard?periodo=${period.key}`}>{period.label}</Link> › {player.name}</p>
      <h1>{player.name}</h1>
      {player.veknId && <p className="muted">VEKN {player.veknId}</p>}

      {standing ? (
        <p>
          <strong>{standing.position}º</strong> · {standing.gw} GW · {fmt(standing.vp)} VP · {standing.tables} mesas em {standing.days} dia(s)
        </p>
      ) : (
        <p className="muted">Sem resultados em {period.label.toLowerCase()}.</p>
      )}

      <h2>Dias de jogo</h2>
      {periodHistory.length === 0 ? (
        <p className="muted">Nenhum.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Data</th><th>Local</th><th className="num">Mesas</th><th className="num">GW</th><th className="num">VP</th><th>Deck</th></tr>
          </thead>
          <tbody>
            {periodHistory.map((h) => (
              <tr key={h.resultId}>
                <td>{h.date.split("-").reverse().join("/")}</td>
                <td>{h.location}</td>
                <td className="num">{h.tables}</td>
                <td className="num">{h.gw}</td>
                <td className="num">{fmt(h.vp)}</td>
                <td>{h.deckName ? `${h.deckName} (v${h.deckVersion})` : <span className="muted">não informado</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Decks jogados</h2>
      {decks.filter((d) => d.versions.some((v) => usedVersionIds.has(v.id))).length === 0 && <p className="muted">Nenhum deck registrado nesse período.</p>}
      {decks.map(({ deck, versions }) =>
        versions
          .filter((v) => usedVersionIds.has(v.id))
          .map((v) => (
            <div className="card" key={v.id}>
              <h3>
                {deck.name} <small className="muted">versão {v.version} · {periodHistory.filter((h) => h.deckVersionId === v.id).length} dia(s)</small>
              </h3>
              {deck.sourceUrl && <p><a href={deck.sourceUrl} target="_blank" rel="noreferrer">Abrir na origem</a></p>}
              <DeckList cards={v.cards} />
            </div>
          )),
      )}
    </>
  );
}
