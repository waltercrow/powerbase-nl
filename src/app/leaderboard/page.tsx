import Link from "next/link";
import { parsePeriod } from "@/lib/period";
import { availablePeriods, resultRowsForPeriod } from "@/lib/queries";
import { computeStandings } from "@/lib/ranking";

const fmt = (n: number, digits = 1) => n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; minimo?: string }>;
}) {
  const sp = await searchParams;
  const period = parsePeriod(sp.periodo);
  const minTables = Math.max(0, Number(sp.minimo ?? 0) || 0);
  const [rows, periods] = await Promise.all([resultRowsForPeriod(period), availablePeriods()]);
  const standings = computeStandings(rows, minTables);
  const below = new Set(rows.map((r) => r.playerId)).size - standings.length;
  const link = (periodo: string) => `/leaderboard?periodo=${periodo}${minTables ? `&minimo=${minTables}` : ""}`;

  return (
    <>
      <h1>{period.label}</h1>
      <p className="muted">Ordem: GW, depois VP. Empate nos dois divide a posição.</p>

      <div className="card periods">
        <strong>Período: </strong>
        {periods.years.map((y) => (
          <Link key={y} href={link(y)} className={period.key === y ? "on" : ""}>{y}</Link>
        ))}
        <Link href={link("tudo")} className={period.key === "tudo" ? "on" : ""}>Tudo</Link>
        {periods.months.length > 0 && (
          <form method="get" style={{ display: "inline-flex", gap: 8, marginLeft: 12 }}>
            <select name="periodo" defaultValue={period.key.length === 7 ? period.key : ""}>
              <option value="" disabled>Mês...</option>
              {periods.months.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <input className="small" type="number" name="minimo" min={0} placeholder="mín. mesas" defaultValue={minTables || ""} />
            <button className="secondary" type="submit">Ver</button>
          </form>
        )}
      </div>

      {standings.length === 0 ? (
        <p>Nenhum resultado nesse período.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Jogador</th>
              <th className="num">Dias</th>
              <th className="num">Mesas</th>
              <th className="num">GW</th>
              <th className="num">VP</th>
              <th className="num">VP/mesa</th>
              <th className="num">% GW</th>
              <th>Deck mais jogado</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((s) => (
              <tr key={s.playerId}>
                <td>{s.position}</td>
                <td>
                  <Link href={`/jogadores/${s.playerId}?periodo=${period.key}`}>{s.playerName}</Link>
                  {s.veknId && <div className="muted"><small>VEKN {s.veknId}</small></div>}
                </td>
                <td className="num">{s.days}</td>
                <td className="num">{s.tables}</td>
                <td className="num"><strong>{s.gw}</strong></td>
                <td className="num">{fmt(s.vp)}</td>
                <td className="num">{fmt(s.vpPerTable, 2)}</td>
                <td className="num">{Math.round(s.gwRate * 100)}%</td>
                <td>{s.topDeck ?? <span className="muted">sem deck</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {below > 0 && <p className="muted">{below} jogador(es) abaixo do mínimo de {minTables} mesas.</p>}
    </>
  );
}
