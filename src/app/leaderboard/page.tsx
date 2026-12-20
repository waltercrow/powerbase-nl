import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { parsePeriod } from "@/lib/period";
import { availablePeriods, periodSummary, photoVersions, resultRowsForPeriod } from "@/lib/queries";
import { computeStandings } from "@/lib/ranking";
import { Filters } from "./Filters";

const fmt = (n: number, digits = 1) => n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const shortDate = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`;
const longDate = (d: string) => `${Number(d.slice(8, 10))} de ${MONTHS[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`;

/** Data de hoje no fuso do playgroup, no formato AAAA-MM-DD. */
function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; minimo?: string }>;
}) {
  const sp = await searchParams;
  const period = parsePeriod(sp.periodo);
  const minTables = Math.max(0, Number(sp.minimo ?? 0) || 0);
  const today = todayIso();
  const [rows, periods, summary] = await Promise.all([resultRowsForPeriod(period), availablePeriods(), periodSummary(period, today)]);
  const standings = computeStandings(rows, minTables);
  const below = new Set(rows.map((r) => r.playerId)).size - standings.length;
  const leader = standings[0];
  const photos = await photoVersions(standings.map((s) => s.playerId));

  const thisYear = Number(today.slice(0, 4));
  const seasons = [...new Set([...periods.years, String(thisYear), String(thisYear + 1)])].sort().reverse();
  const season = period.key === "tudo" ? "tudo" : period.key.slice(0, 4);
  const month = period.key.length === 7 ? period.key.slice(5, 7) : "";

  return (
    <div className="lb">
      <div className="lb-head">
        <div>
          <h1>{month ? `${MONTHS[Number(month) - 1].replace(/^./, (c) => c.toUpperCase())} · Temporada ${season}` : period.label}</h1>
          <p className="lb-sub">
            {summary.lastDate
              ? `Atualizado após o ${summary.days}º dia de jogo · ${longDate(summary.lastDate)} · `
              : ""}
            ordem: GW, depois VP
          </p>
        </div>
        <Filters seasons={seasons} season={season} month={month} minimum={minTables} />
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
        <div className="stat">
          <span className="label">Próximo dia de jogo</span>
          <strong className="text">
            {summary.next
              ? `${summary.next.date === today ? "Hoje" : shortDate(summary.next.date)}${summary.next.location ? ` · ${summary.next.location}` : ""}`
              : "A definir"}
          </strong>
        </div>
      </div>

      {standings.length === 0 ? (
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
                <th className="num" title="Victory Points somados em todas as mesas">VP</th>
                <th className="num" title="VP dividido pelo número de mesas">Média VP</th>
                <th className="num" title="Mesas vencidas sobre mesas jogadas">% GW</th>
                <th>Deck mais jogado</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((s) => (
                <tr key={s.playerId} className={s.position === 1 ? "first" : undefined}>
                  <td className={`pos p${s.position}`}>{s.position}</td>
                  <td>
                    <Link className="player" href={`/jogadores/${s.playerId}?periodo=${period.key}`}>
                      <Avatar playerId={s.playerId} name={s.playerName} version={photos.get(s.playerId)} />
                      <span>
                        <strong>{s.playerName}</strong>
                        {s.veknId && <small>VEKN {s.veknId}</small>}
                      </span>
                    </Link>
                  </td>
                  <td className="num">{s.days}</td>
                  <td className="num">{s.tables}</td>
                  <td className="num gw">{s.gw}</td>
                  <td className="num">{fmt(s.vp)}</td>
                  <td className="num dim">{fmt(s.vpPerTable, 2)}</td>
                  <td className="num dim">{Math.round(s.gwRate * 100)}%</td>
                  <td>{s.topDeck ? <span className="pill">{s.topDeck}</span> : <span className="faint">sem deck</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="lb-foot">Clique em um jogador para ver o histórico e a decklist.</p>
    </div>
  );
}
