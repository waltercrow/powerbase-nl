import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { Avatar } from "@/components/Avatar";
import { DeckSheet } from "@/components/DeckSheet";
import { getDb, schema } from "@/db";
import { cryptInfo } from "@/lib/cardInfo";
import { shortDate } from "@/lib/dates";
import { inPeriod, parsePeriod } from "@/lib/period";
import { photoVersions, playerDecks, playerHistory, resultRowsForPeriod } from "@/lib/queries";
import { computeStandings } from "@/lib/ranking";

const vp1 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const vp2 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const SOURCE: Record<string, string> = { vdb: "VDB", amaranth: "Amaranth", vtesdecks: "VTES Decks" };
const dateBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export default async function PlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ periodo?: string; deck?: string; aba?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const period = parsePeriod(sp.periodo);
  const tab = sp.aba === "pontuacao" ? "pontuacao" : "geral";
  const db = await getDb();
  const [player] = await db.select().from(schema.players).where(eq(schema.players.id, Number(id)));
  if (!player || !player.active) notFound();

  const [history, decks, rows, photos] = await Promise.all([
    playerHistory(player.id),
    playerDecks(player.id),
    resultRowsForPeriod(period),
    photoVersions([player.id]),
  ]);
  const standing = computeStandings(rows).find((s) => s.playerId === player.id);
  const periodHistory = history.filter((h) => inPeriod(h.date, period));
  const firstYear = history.length ? history[history.length - 1].date.slice(0, 4) : String(player.createdAt.getFullYear());

  // Decks usados no período, do mais jogado para o menos jogado.
  const usage = new Map<number, { tables: number; gw: number; days: number }>();
  for (const h of periodHistory) {
    if (!h.deckVersionId) continue;
    const u = usage.get(h.deckVersionId) ?? { tables: 0, gw: 0, days: 0 };
    usage.set(h.deckVersionId, { tables: u.tables + h.tables, gw: u.gw + h.gw, days: u.days + 1 });
  }
  const played = decks
    .flatMap(({ deck, versions }) => versions.filter((v) => usage.has(v.id)).map((v) => ({ deck, version: v, ...usage.get(v.id)! })))
    .sort((a, b) => b.tables - a.tables || b.gw - a.gw);
  const selected = played.find((p) => String(p.version.id) === sp.deck) ?? played[0];
  const info = selected ? await cryptInfo(selected.version.cards.filter((c) => c.kind === "Crypt").map((c) => c.id)) : new Map();

  const link = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    q.set("periodo", period.key);
    for (const [k, v] of Object.entries({ deck: sp.deck, aba: tab === "geral" ? undefined : tab, ...extra })) if (v) q.set(k, v);
    return `/jogadores/${player.id}?${q.toString()}`;
  };

  return (
    <div className="profile">
      <p className="crumbs">
        <Link href={`/leaderboard?periodo=${period.key}`}>Leaderboard · {period.label}</Link> <span>›</span> {player.name}
      </p>

      <header className="pf-head">
        <Avatar playerId={player.id} name={player.name} version={photos.get(player.id)} size={88} />
        <div className="pf-who">
          <h1>{player.name}</h1>
          <p>
            {player.veknId ? `VEKN ${player.veknId}` : "Convidado"} · no playgroup desde {firstYear}
          </p>
        </div>
        <dl className="pf-stats">
          <div>
            <dt>Posição</dt>
            <dd className={standing?.position === 1 ? "gold" : ""}>{standing ? `${standing.position}º` : "—"}</dd>
          </div>
          <div>
            <dt>GW</dt>
            <dd>{standing?.gw ?? 0}</dd>
          </div>
          <div>
            <dt>VP</dt>
            <dd>{vp1(standing?.vp ?? 0)}</dd>
          </div>
          <div>
            <dt>Média VP</dt>
            <dd>{standing && standing.tables ? vp2(standing.vp / standing.tables) : "—"}</dd>
          </div>
          <div>
            <dt>Mesas</dt>
            <dd>{standing?.tables ?? 0}</dd>
          </div>
        </dl>
      </header>

      <div className="lb-tabs">
        <nav>
          <Link href={link({ aba: undefined })} className={tab === "geral" ? "on" : ""}>Visão geral</Link>
          <Link href={link({ aba: "pontuacao", deck: undefined })} className={tab === "pontuacao" ? "on" : ""}>Pontuação</Link>
        </nav>
      </div>

      {tab === "pontuacao" ? (
        <div className="lb-empty">A explicação de como a pontuação funciona vai ficar aqui.</div>
      ) : (
        <div className="pf-grid">
          <section className="panel pf-deck">
            {selected ? (
              <>
                <div className="pf-deck-head">
                  <div>
                    <h2>{selected.deck.name}</h2>
                    <p>
                      Versão {selected.version.version} · importada {SOURCE[selected.deck.source] ? `do ${SOURCE[selected.deck.source]} ` : ""}em{" "}
                      {dateBr(selected.version.importedAt)} · {selected.tables} mesas · {selected.gw} GW
                    </p>
                  </div>
                  <div className="pf-deck-tools">
                    <span className="chip">Cripta {selected.version.cryptCount}</span>
                    <span className="chip">Biblioteca {selected.version.libraryCount}</span>
                    {selected.deck.sourceUrl && (
                      <a className="btn-ghost" href={selected.deck.sourceUrl} target="_blank" rel="noreferrer">
                        Abrir {SOURCE[selected.deck.source] ? `no ${SOURCE[selected.deck.source]}` : "na origem"} ↗
                      </a>
                    )}
                  </div>
                </div>
                <DeckSheet cards={selected.version.cards} info={info} />
              </>
            ) : (
              <p className="pf-none">Nenhum deck registrado {period.key === "tudo" ? "até agora" : `em ${period.label.toLowerCase()}`}.</p>
            )}
          </section>

          <aside className="pf-side">
            <section className="panel">
              <h3>Últimos dias de jogo</h3>
              {periodHistory.length === 0 ? (
                <p className="pf-none">Sem jogos {period.key === "tudo" ? "ainda" : `em ${period.label.toLowerCase()}`}.</p>
              ) : (
                <table className="pf-table">
                  <thead>
                    <tr>
                      <th>Dia</th>
                      <th>Deck</th>
                      <th className="num">Mesas</th>
                      <th className="num">VP</th>
                      <th className="num">GW</th>
                    </tr>
                  </thead>
                  <tbody>
                    {periodHistory.slice(0, 8).map((h) => (
                      <tr key={h.resultId}>
                        <td className="dim">{shortDate(h.date)}</td>
                        <td className="deck">{h.deckName ?? <span className="faint">—</span>}</td>
                        <td className="num">{h.tables}</td>
                        <td className="num">{vp1(h.vp)}</td>
                        <td className="num gw">{h.gw || <span className="faint">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {played.length > 0 && (
              <section className="panel">
                <h3>Decks {period.key === "tudo" ? "jogados" : period.key.length === 4 ? "na temporada" : "no mês"}</h3>
                <ul className="pf-decks">
                  {played.map((p) => (
                    <li key={p.version.id}>
                      <Link href={link({ deck: String(p.version.id) })} className={p === selected ? "on" : ""}>
                        <span>
                          {p.deck.name}
                          {decks.find((d) => d.deck.id === p.deck.id)!.versions.length > 1 && <small> v{p.version.version}</small>}
                        </span>
                        <em>
                          {p.tables} mesas · {p.gw} GW
                        </em>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
