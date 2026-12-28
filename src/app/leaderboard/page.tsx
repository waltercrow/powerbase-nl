import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { MONTHS, capitalize, longDate, shortDate, todayIso } from "@/lib/dates";
import { parsePeriod } from "@/lib/period";
import { FIRST_SEASON, TEST_SEASON, seasonLabel } from "@/lib/season";
import { availablePeriods, deckRowsForPeriod, missingDeckCount, periodSummary, photoVersions, resultRowsForPeriod, tiesForPeriod, unpublishedTables } from "@/lib/queries";
import { computeDeckStandings, computeStandings } from "@/lib/ranking";
import { currentPlayer } from "@/lib/session";
import { Filters } from "./Filters";
import { Pantheon } from "./Pantheon";
import { loadDeckRatings } from "@/lib/deckStrengthData";

const fmt = (n: number, digits = 1) => n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; minimo?: string; aba?: string }>;
}) {
  const sp = await searchParams;
  const period = parsePeriod(sp.periodo);
  const minTables = Math.max(0, Number(sp.minimo ?? 0) || 0);
  const tab = sp.aba === "decks" ? "decks" : sp.aba === "panteao" ? "panteao" : "jogadores";
  const today = todayIso();
  const me = await currentPlayer();
  const [rows, periods, summary, deckRows, missing, waiting, ties] = await Promise.all([
    resultRowsForPeriod(period),
    availablePeriods(),
    periodSummary(period, today),
    tab === "decks" ? deckRowsForPeriod(period) : Promise.resolve([]),
    me ? missingDeckCount(me.id) : Promise.resolve(0),
    me ? unpublishedTables() : Promise.resolve([]),
    tiesForPeriod(period),
  ]);
  const standings = computeStandings(rows, minTables);
  const below = new Set(rows.map((r) => r.playerId)).size - standings.length;
  const leader = standings[0];
  const photos = await photoVersions(standings.map((s) => s.playerId));
  const decks = computeDeckStandings(deckRows);

  const thisYear = Math.max(Number(today.slice(0, 4)), TEST_SEASON);
  const seasons = [...new Set([...periods.years, String(thisYear), String(thisYear + 1), String(FIRST_SEASON)])].filter((y) => Number(y) >= TEST_SEASON).sort().reverse();
  const season = period.key === "tudo" ? "tudo" : period.key.slice(0, 4);
  const month = period.key.length === 7 ? period.key.slice(5, 7) : "";
  const query = (aba: string) => `/leaderboard?periodo=${period.key}${minTables ? `&minimo=${minTables}` : ""}${aba !== "jogadores" ? `&aba=${aba}` : ""}`;
  const ratings = tab === "decks" ? await loadDeckRatings() : new Map<number, { rating: number }>();
  const pantheonYear = season === "tudo" ? thisYear : Number(season);

  return (
    <div className="lb">
      {waiting.slice(0, 3).map((w) => (
        <Link key={w.gameDayId} href={me?.isOrganizer ? `/organizador/dias/${w.gameDayId}#validar` : `/mesa/${w.gameDayId}`} className="notice">
          <strong>{w.tables === 1 ? "1 mesa" : `${w.tables} mesas`} de {shortDate(w.date)} ainda {w.tables === 1 ? "não conta" : "não contam"} aqui.</strong>{" "}
          {me?.isOrganizer ? "Confira e publique os pontos." : "O organizador precisa publicar. Veja a parcial do dia."}
          <span className="arrow">→</span>
        </Link>
      ))}
      {missing > 0 && (
        <Link href="/meus-jogos" className="notice">
          <strong>Falta escolher o deck</strong> em {missing === 1 ? "1 dia de jogo" : `${missing} dias de jogo`}. Informe em Meus jogos para ele contar no ranking de decks.
          <span className="arrow">→</span>
        </Link>
      )}

      <div className="lb-head">
        <div>
          <h1>{month ? `${capitalize(MONTHS[Number(month) - 1])} · ${seasonLabel(season)}` : period.label}</h1>
          {summary.lastDate && (
            <p className="lb-sub">
              Atualizado após o {summary.days}º dia de jogo · {longDate(summary.lastDate)}
            </p>
          )}
        </div>
        <Filters seasons={seasons} season={season} month={month} minimum={minTables} tab={tab} />
      </div>

      <div className="lb-stats">
        <div className="stat">
          <span className="label">Dias de jogo</span>
          <strong>{summary.days}</strong>
        </div>
        <div className="stat">
          <span className="label">Jogadores no ranking</span>
          <strong>
            {standings.length}
            {below > 0 && <small> + {below} abaixo do mínimo</small>}
          </strong>
        </div>
        <div className="stat">
          <span className="label">Líder</span>
          <strong className="text">{leader ? leader.playerName : "—"}</strong>
        </div>
        <Link href="/calendario" className="stat link">
          <span className="label">Próximo dia de jogo</span>
          <strong className="text">
            {summary.next
              ? `${summary.next.date === today ? "Hoje" : shortDate(summary.next.date)}${summary.next.location ? ` · ${summary.next.location}` : ""}`
              : "A definir"}
          </strong>
        </Link>
      </div>

      <div className="lb-tabs">
        <nav>
          <Link href={query("jogadores")} className={tab === "jogadores" ? "on" : undefined}>Jogadores</Link>
          <Link href={query("decks")} className={tab === "decks" ? "on" : undefined}>Decks</Link>
          <Link href={query("panteao")} className={tab === "panteao" ? "on" : undefined}>Panteão e deck do mês</Link>
        </nav>
        {tab === "jogadores" && season !== "tudo" && me && (
          <a className="btn-ghost" href={`/cartao/temporada/${season}`} target="_blank" rel="noreferrer">Cartão de caçada</a>
        )}
        {tab !== "panteao" && (
          <a className="btn-ghost" href={`/leaderboard/csv?periodo=${period.key}${minTables ? `&minimo=${minTables}` : ""}&aba=${tab}`} download>
            Exportar CSV
          </a>
        )}
      </div>

      {tab === "panteao" ? (
        <Pantheon year={pantheonYear} showChampionships={Boolean(me?.isOrganizer)} />
      ) : tab === "jogadores" ? (
        standings.length === 0 ? (
          <div className="lb-empty">Nenhum resultado nesse período.</div>
        ) : (
          <div className="lb-table-wrap">
            <table className="lb-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Jogador</th>
                  <th className="num" title="Em quantos dias de jogo a pessoa jogou">Presenças</th>
                  <th className="num" title="Total de mesas jogadas">Mesas</th>
                  <th className="num" title="Game Wins: mesas vencidas">GW</th>
                  <th className="num" title="Mesas que terminaram empatadas, sem GW">Empates</th>
                  <th className="num" title="Victory Points somados em todas as mesas">VP</th>
                  <th className="num" title="Tournament Points: pontos pela colocação em VP em cada mesa">TP</th>
                  <th className="num" title="VP dividido pelo número de mesas">Média VP</th>
                  <th className="num" title="Mesas vencidas sobre mesas jogadas">% GW</th>
                  <th>Deck mais jogado</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((s) => (
                  <tr key={s.playerId} className={[s.position === 1 && "first", me?.id === s.playerId && "me"].filter(Boolean).join(" ") || undefined}>
                    <td className={`pos p${s.position}`}>{s.position}</td>
                    <td>
                      <Link className="player" href={`/jogadores/${s.playerId}?periodo=${period.key}`}>
                        <Avatar playerId={s.playerId} name={s.playerName} version={photos.get(s.playerId)} />
                        <span>
                          <strong>
                            {s.playerName}
                            {me?.id === s.playerId && <em className="you">você</em>}
                          </strong>
                          {s.veknId && <small>VEKN {s.veknId}</small>}
                        </span>
                      </Link>
                    </td>
                    <td className="num">{s.days}</td>
                    <td className="num">{s.tables}</td>
                    <td className="num gw">{s.gw}</td>
                    <td className="num dim">{ties.get(s.playerId) ?? 0}</td>
                    <td className="num">{fmt(s.vp)}</td>
                    <td className="num dim">{fmt(s.tp, Number.isInteger(s.tp) ? 0 : 1)}</td>
                    <td className="num dim">{fmt(s.vpPerTable, 2)}</td>
                    <td className="num dim">{Math.round(s.gwRate * 100)}%</td>
                    <td>{s.topDeck ? <span className="pill">{s.topDeck}</span> : <span className="faint">sem deck</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : decks.length === 0 ? (
        <div className="lb-empty">Nenhum deck informado nesse período.</div>
      ) : (
        <div className="lb-table-wrap">
          <table className="lb-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Deck</th>
                <th>Piloto</th>
                <th className="num" title="Em quantos dias de jogo o deck foi usado">Presenças</th>
                <th className="num">Mesas</th>
                <th className="num" title="Game Wins: mesas vencidas">GW</th>
                <th className="num">VP</th>
                <th className="num" title="Mesas vencidas sobre mesas jogadas">% GW</th>
                <th className="num" title="Força do deck: começa em 1500 e muda a cada mesa validada">Força</th>
              </tr>
            </thead>
            <tbody>
              {decks.map((d) => (
                <tr key={d.deckId} className={[d.position === 1 && "first", me?.id === d.playerId && "me"].filter(Boolean).join(" ") || undefined}>
                  <td className={`pos p${d.position}`}>{d.position}</td>
                  <td><span className="pill strong">{d.deckName}</span></td>
                  <td>
                    <Link className="player plain" href={`/jogadores/${d.playerId}?periodo=${period.key}`}>{d.playerName}</Link>
                  </td>
                  <td className="num">{d.days}</td>
                  <td className="num">{d.tables}</td>
                  <td className="num gw">{d.gw}</td>
                  <td className="num">{fmt(d.vp)}</td>
                  <td className="num dim">{Math.round(d.gwRate * 100)}%</td>
                  <td className="num">{ratings.get(d.deckId) ? Math.round(ratings.get(d.deckId)!.rating) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <details className="lb-legend">
        <summary>O que querem dizer GW, VP e TP?</summary>
        <dl>
          <dt>GW</dt>
          <dd>Game Wins, as mesas vencidas. Vence a mesa quem termina com mais VP e pelo menos 2, sozinho no topo.</dd>
          <dt>Empates</dt>
          <dd>Mesas que terminaram sem vencedor, com jogadores empatados. Não dão GW: cada um soma o seu VP e divide o TP da colocação.</dd>
          <dt>VP</dt>
          <dd>Victory Points. 1 por presa eliminada, mais 1 para quem fica por último na mesa. Se o tempo acaba, cada jogador ainda na mesa ganha ½.</dd>
          <dt>TP</dt>
          <dd>Tournament Points, pela colocação em VP em cada mesa: 60 para o 1º, 48 para o 2º, 36, 24 e 12. Na mesa de 4, o 3º lugar fica vago (60, 48, 24, 12). Quem empata divide a média. Servem de desempate depois de GW e VP, como nos torneios da VEKN.</dd>
        </dl>
        <p>A classificação segue a ordem dos torneios: GW, depois VP, depois TP. Os dias lançados sem mesas não têm TP.</p>
      </details>
      <p className="lb-foot">{tab === "jogadores" ? "Clique em um jogador para ver o histórico e a decklist." : "Só entram os dias em que o jogador informou o deck."}</p>
    </div>
  );
}
