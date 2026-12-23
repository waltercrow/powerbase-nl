import Link from "next/link";
import { ClanMark } from "@/components/ClanMark";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { Avatar } from "@/components/Avatar";
import { DeckSheet } from "@/components/DeckSheet";
import { RatingSpark } from "@/components/RatingSpark";
import { loadPlayerRatings } from "@/lib/deckStrengthData";
import { ShareProfile } from "./ShareProfile";
import { GwChart, PositionChart } from "@/components/Evolution";
import { getDb, schema } from "@/db";
import { cryptInfo } from "@/lib/cardInfo";
import { shortDate, todayIso } from "@/lib/dates";
import { inPeriod, parsePeriod } from "@/lib/period";
import { achievements, attendance, personalRecords, seasonEvolution } from "@/lib/profile";
import { awardCatalog } from "@/lib/awardCatalog";
import { datedResultRows, playerAwardRows, pastGameDayDates, photoVersions, playerDecks, playerHistory, resultRowsForPeriod } from "@/lib/queries";
import { computeStandings } from "@/lib/ranking";
import { currentPlayer } from "@/lib/session";

const vp1 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const vp2 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const SOURCE: Record<string, string> = { vdb: "VDB", amaranth: "Amaranth", vtesdecks: "VTES Decks" };
const dateBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

const tpFmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));

/** Título e descrição do link compartilhado do perfil. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const db = await getDb();
  const [p] = await db.select({ name: schema.players.name, bio: schema.players.bio, active: schema.players.active }).from(schema.players).where(eq(schema.players.id, Number((await params).id)));
  if (!p?.active) return { title: "Jogador · Powerbase NL" };
  return { title: `${p.name} · Powerbase NL`, description: p.bio || `O perfil de ${p.name} no playgroup de V:TES do Powerbase NL.`, openGraph: { title: `${p.name} · Powerbase NL`, description: p.bio || "Perfil no Powerbase NL" } };
}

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

  const [allHistory, decks, rows, photos, allRows, allDays] = await Promise.all([
    playerHistory(player.id),
    playerDecks(player.id),
    resultRowsForPeriod(period),
    photoVersions([player.id]),
    datedResultRows(),
    pastGameDayDates(todayIso()),
  ]);
  const awardRows = await playerAwardRows(player.id);
  const awardByKey = await awardCatalog();
  const standing = computeStandings(rows).find((s) => s.playerId === player.id);
  const myRating = (await loadPlayerRatings()).get(player.id);
  // O perfil público mostra só dias validados; o parcial fica na tela do dia.
  const history = allHistory.filter((h) => h.validatedAt != null);
  const periodHistory = history.filter((h) => inPeriod(h.date, period));
  const firstYear = history.length ? history[history.length - 1].date.slice(0, 4) : String(player.createdAt.getFullYear());

  // Presença, recordes, evolução e conquistas.
  const periodDays = allDays.filter((d) => inPeriod(d, period));
  const myRows = allRows.filter((r) => r.playerId === player.id);
  const myPeriodRows = myRows.filter((r) => inPeriod(r.date, period));
  const presence = attendance(periodDays, new Set(myPeriodRows.map((r) => r.date)));
  const records = personalRecords(myPeriodRows);
  const evoYear = period.key === "tudo" ? (allRows.at(-1)?.date.slice(0, 4) ?? "") : period.key.slice(0, 4);
  const evolution = seasonEvolution(allRows, player.id, evoYear);
  // Só as conquistadas: primeiro as entregues pelo organizador, depois as automáticas.
  const badges = [
    ...awardRows
      .filter((a) => awardByKey.get(a.award)?.kind === "conquista")
      .map((a) => ({ key: a.award, name: awardByKey.get(a.award)!.name, how: awardByKey.get(a.award)!.how, earnedOn: a.date ?? a.createdAt.toISOString().slice(0, 10), note: a.note, vtes: true })),
    ...achievements(allRows, player.id)
      .filter((b) => b.earnedOn)
      .map((b) => ({ ...b, note: "", vtes: false })),
  ];
  const highlights = awardRows
    .filter((a) => awardByKey.get(a.award)?.kind === "destaque")
    .map((a) => ({ ...a, date: a.date ?? a.createdAt.toISOString().slice(0, 10), def: awardByKey.get(a.award)! }))
    .sort((x, y) => y.date.localeCompare(x.date));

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
  const viewer = await currentPlayer();
  const canSeePrivate = viewer?.id === player.id || Boolean(viewer?.isOrganizer);
  // Todos os decks que o jogador subiu (a versão mais nova de cada). Os privados só aparecem para ele e o organizador.
  const shelf = decks
    .filter(({ deck }) => !deck.isPrivate || canSeePrivate)
    .map(({ deck, versions }) => {
      const version = [...versions].sort((a, b) => b.version - a.version)[0];
      const used = versions.reduce(
        (t, v) => {
          const u = usage.get(v.id);
          return u ? { tables: t.tables + u.tables, gw: t.gw + u.gw, days: t.days + u.days } : t;
        },
        { tables: 0, gw: 0, days: 0 },
      );
      return { deck, version, ...used };
    })
    .sort((a, b) => Number(b.deck.isMain) - Number(a.deck.isMain) || b.tables - a.tables || a.deck.name.localeCompare(b.deck.name));
  const selected =
    played.find((p) => String(p.version.id) === sp.deck) ??
    shelf.find((p) => String(p.version.id) === sp.deck) ??
    played.filter((p) => p.deck.isMain).sort((a, b) => b.version.version - a.version.version)[0] ??
    played[0] ??
    shelf[0];
  // Brasão: até 3 conquistas escolhidas pelo jogador e o deck principal.
  const autoAwards = achievements(allRows, player.id);
  const crest = (player.featuredAward ?? "")
    .split(",")
    .filter(Boolean)
    .map((k) => (k.startsWith("auto:") ? autoAwards.find((a) => `auto:${a.key}` === k && a.earnedOn)?.name : awardByKey.get(k)?.name))
    .filter((n): n is string => Boolean(n));
  const crestDeck = [...played, ...shelf].find((p) => p.deck.isMain);
  const historyVisible = player.showHistory || viewer?.id === player.id || Boolean(viewer?.isOrganizer);
  const listVisible = !selected?.deck.isPrivate || canSeePrivate;
  const info = selected && listVisible ? await cryptInfo(selected.version.cards.map((c) => c.id)) : new Map();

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

      {viewer?.id === player.id && (
        <p className="notice pf-self">
          Este é o seu perfil como os outros jogadores veem. Para mudar foto, nome, frase ou clã, vá em <Link href="/minha-conta">Minha conta › Editar perfil</Link>.
        </p>
      )}

      <header className={`pf-head ${player.coverCardImg ? "has-cover" : ""}`}>
        {player.coverCardImg && <div className="pf-cover" style={{ backgroundImage: `url(${player.coverCardImg})` }} aria-hidden />}
        <span className="photo-wrap">
          <Avatar playerId={player.id} name={player.name} version={photos.get(player.id)} size={88} />
          {player.favoriteClan && <ClanMark clan={player.favoriteClan} size={32} />}
        </span>
        <div className="pf-who">
          <h1>
            {player.name}
          </h1>
          {player.bio && <p className="pf-bio">“{player.bio}”</p>}
          <p>
            {player.veknId ? `VEKN ${player.veknId}` : "Convidado"} · no playgroup desde {firstYear}
          </p>
          {(crest.length > 0 || crestDeck) && (
            <p className="pf-crest" aria-label="Brasão">
              {crest.map((n) => (
                <span key={n} className="pf-feat"><i className="seal" />{n}</span>
              ))}
              {crestDeck && (
                <Link className="pf-feat deck" href={link({ deck: String(crestDeck.version.id) })}>
                  {crestDeck.deck.name}
                </Link>
              )}
            </p>
          )}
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
            <dt title="Tournament Points">TP</dt>
            <dd>{tpFmt(standing?.tp ?? 0)}</dd>
          </div>
          <div>
            <dt>Média VP</dt>
            <dd>{standing && standing.tables ? vp2(standing.vp / standing.tables) : "—"}</dd>
          </div>
          <div>
            <dt>Mesas</dt>
            <dd>{standing?.tables ?? 0}</dd>
          </div>
          <div>
            <dt title="Rating estilo Elo sobre todas as mesas validadas. Começa em 1500.">Rating</dt>
            <dd>{myRating ? Math.round(myRating.rating) : "—"}</dd>
          </div>
        </dl>
        {myRating && myRating.history.length > 1 && (
          <div className="pf-rating">
            <RatingSpark points={myRating.history} width={240} />
            <small className="faint">Rating em {myRating.tables} mesas. Sobe quando termina à frente de quem tem rating maior.</small>
          </div>
        )}
        <ShareProfile name={player.name} />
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
        <>
        <div className="pf-strip">
          <div className="stat">
            <span className="label">Presença</span>
            <strong>{presence.played}<small> de {presence.total} dias</small></strong>
          </div>
          <div className="stat">
            <span className="label">Maior sequência</span>
            <strong>{presence.longest}<small> {presence.longest === 1 ? "dia" : "dias seguidos"}</small></strong>
            {presence.current > 0 && presence.current !== presence.longest && <em>atual: {presence.current}</em>}
          </div>
          <div className="stat">
            <span className="label">Melhor dia</span>
            {records.bestDay ? (
              <>
                <strong>{records.bestDay.gw} GW<small> · {vp1(records.bestDay.vp)} VP</small></strong>
                <em>{shortDate(records.bestDay.date)}{records.bestDay.deckName ? ` · ${records.bestDay.deckName}` : ""}</em>
              </>
            ) : (
              <strong className="none">—</strong>
            )}
          </div>
          <div className="stat">
            <span className="label">Melhor deck</span>
            {records.bestDeck ? (
              <>
                <strong className="text">{records.bestDeck.name}</strong>
                <em>{Math.round(records.bestDeck.rate * 100)}% de GW · {records.bestDeck.tables} mesas</em>
              </>
            ) : (
              <strong className="none">—</strong>
            )}
          </div>
        </div>

        {evolution.length > 0 && (
          <section className="panel pf-evo">
            <div>
              <h3>Posição ao fim de cada mês <span>{evoYear}</span></h3>
              <PositionChart points={evolution} />
            </div>
            <div>
              <h3>GW por mês <span>{evoYear}</span></h3>
              <GwChart points={evolution} />
            </div>
          </section>
        )}

        <div className="pf-grid">
          <section className="panel pf-deck">
            {selected ? (
              <>
                <div className="pf-deck-head">
                  <div>
                    <h2>
                      {selected.deck.isMain && <span className="md-star" title="Deck principal">★</span>}
                      {selected.deck.name}
                      {selected.deck.archetype && <span className="chip md-arch">{selected.deck.archetype}</span>}
                    </h2>
                    <p>
                      Versão {selected.version.version} · importada {SOURCE[selected.deck.source] ? `do ${SOURCE[selected.deck.source]} ` : ""}em{" "}
                      {dateBr(selected.version.importedAt)} · {selected.tables} mesas · {selected.gw} GW
                    </p>
                  </div>
                  <div className="pf-deck-tools">
                    <span className="chip">Cripta {selected.version.cryptCount}</span>
                    <span className="chip">Biblioteca {selected.version.libraryCount}</span>
                    {viewer && <Link className="btn-ghost" href={`/meus-decks/duelo?b=${selected.deck.id}`}>Duelo de decks</Link>}
                    {selected.deck.sourceUrl && listVisible && (
                      <a className="btn-ghost" href={selected.deck.sourceUrl} target="_blank" rel="noreferrer">
                        Abrir {SOURCE[selected.deck.source] ? `no ${SOURCE[selected.deck.source]}` : "na origem"} ↗
                      </a>
                    )}
                  </div>
                </div>
                {listVisible ? (
                  <>
                    {selected.deck.isPrivate && <p className="md-privacy priv">Lista privada: só você e o organizador veem as cartas.</p>}
                    <DeckSheet cards={selected.version.cards} info={info} />
                  </>
                ) : (
                  <p className="md-privacy priv">
                    <i className="lock" /> {player.name.split(" ")[0]} deixou esta lista privada.
                  </p>
                )}
              </>
            ) : (
              <p className="pf-none">Nenhum deck registrado {period.key === "tudo" ? "até agora" : `em ${period.label.toLowerCase()}`}.</p>
            )}
          </section>

          <aside className="pf-side">
            {badges.length > 0 && (
              <section className="panel">
                <h3>Conquistas <span className="count">{badges.length}</span></h3>
                <ul className="badges">
                  {badges.map((b) => (
                    <li key={b.key} className={b.vtes ? "on vtes" : "on"} title={b.how}>
                      <i className="seal" />
                      <div>
                        <strong>{b.name}</strong>
                        <small>
                          {b.how} · {shortDate(b.earnedOn!)} {b.earnedOn!.slice(0, 4)}
                        </small>
                        {b.note && <small className="note">“{b.note}”</small>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {highlights.length > 0 && (
              <section className="panel">
                <h3>Destaques <span className="count">{highlights.length}</span></h3>
                <ul className="highlights">
                  {highlights.slice(0, 6).map((h, i) => (
                    <li key={i}>
                      <span className="when">{shortDate(h.date)} {h.date.slice(0, 4)}</span>
                      <strong>{h.def.key === "outro" ? h.note : h.def.name}</strong>
                      {h.def.key !== "outro" && <small>{h.note || h.def.how}</small>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {historyVisible && (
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
                      <th className="num" title="Tournament Points">TP</th>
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
                        <td className="num dim">{h.tp ? tpFmt(h.tp) : <span className="faint">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            )}

            {shelf.length > 0 && (
              <section className="panel">
                <h3>{viewer?.id === player.id ? "Meus decks" : `Decks de ${player.name.split(" ")[0]}`}</h3>
                <ul className="pf-decks">
                  {shelf.map((p) => (
                    <li key={p.deck.id}>
                      <Link href={link({ deck: String(p.version.id) })} className={selected?.deck.id === p.deck.id && selected.version.id === p.version.id ? "on" : ""}>
                        <span>
                          {p.deck.isMain && <span className="md-star" title="Deck principal">★</span>}
                          {p.deck.name}
                          {p.deck.isPrivate && <small className="pf-priv"> · privado</small>}
                        </span>
                        <em>
                          {p.deck.archetype ? `${p.deck.archetype} · ` : ""}
                          {p.tables ? `${p.tables} mesas · ${p.gw} GW` : `Cripta ${p.version.cryptCount} · Biblioteca ${p.version.libraryCount}`}
                        </em>
                      </Link>
                    </li>
                  ))}
                </ul>
                {viewer?.id === player.id && (
                  <p className="faint">Deck privado só aparece para você e o organizador. Mude em <Link href="/meus-decks">Meus decks</Link>.</p>
                )}
              </section>
            )}

            {played.length > 0 && (
              <section className="panel">
                <h3>Decks {period.key === "tudo" ? "jogados" : period.key.length === 4 ? "na temporada" : "no mês"}</h3>
                <ul className="pf-decks">
                  {played.map((p) => (
                    <li key={p.version.id}>
                      <Link href={link({ deck: String(p.version.id) })} className={p === selected ? "on" : ""}>
                        <span>
                          {p.deck.isMain && <span className="md-star" title="Deck principal">★</span>}
                          {p.deck.name}
                          {decks.find((d) => d.deck.id === p.deck.id)!.versions.length > 1 && <small> v{p.version.version}</small>}
                        </span>
                        <em>
                          {p.deck.archetype ? `${p.deck.archetype} · ` : ""}{p.tables} mesas · {p.gw} GW
                        </em>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
        </>
      )}
    </div>
  );
}
