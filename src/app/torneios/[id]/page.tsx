import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlayer } from "@/lib/auth";
import { WEEKDAYS, capitalize, longDate, weekday } from "@/lib/dates";
import { loadTournament } from "@/lib/tournamentData";
import { championshipOfDay } from "@/lib/championships";
import { Convocation } from "@/components/Convocation";
import { todayIso } from "@/lib/dates";

export const metadata = { title: "Torneio · Powerbase NL" };
export const dynamic = "force-dynamic";

const n = (v: number | null | undefined) => (v == null ? "—" : String(v).replace(".", ","));

/** Classificação de um torneio: preliminares por GW, VP e TP, e a final. */
export default async function TorneioPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlayer();
  const t = await loadTournament(Number((await params).id));
  if (!t) notFound();
  const { day, standings, people, rounds } = t;
  // Campeonatos estão fora do site por enquanto: os espólios só aparecem para o organizador.
  const champ = me.isOrganizer ? await championshipOfDay(day.id) : null;
  const prelim = rounds.filter((r) => r !== day.finalRound);
  const winner = standings.find((s) => s.winner);
  const finalists = standings.filter((s) => s.finalist);
  const nameOf = (id: number) => people.get(id)?.name ?? "?";

  return (
    <>
      {me.isOrganizer && <p className="muted"><Link href={`/organizador/dias/${day.id}`}>Dia do torneio</Link> › classificação</p>}
      <div className="tn-head">
        <span className="tn-badge">Torneio</span>
        <h1>{day.tournamentName}</h1>
        <p className="dy-sub">
          {capitalize(WEEKDAYS[weekday(day.date)])}, {longDate(day.date)} · {day.location || "Local a definir"}
          {day.veknEventId && <> · evento VEKN <a href={`https://www.vekn.net/event-calendar/event/${day.veknEventId}`} target="_blank" rel="noreferrer">#{day.veknEventId}</a></>}
        </p>
        <p className="muted">
          {prelim.length} de {day.plannedRounds} rodadas preliminares jogadas
          {day.finalRound != null ? " · final jogada" : ""}
          {day.multiDeck ? " · multi-deck" : ""}
        </p>
        {(day.winnerPrize || day.participantPrize) && (
          <p className="tn-prize">
            {day.winnerPrize && <><b>Vencedor:</b> {day.winnerPrize}</>}
            {day.winnerPrize && day.participantPrize && " · "}
            {day.participantPrize && <><b>Participantes:</b> {day.participantPrize}</>}
          </p>
        )}
      </div>

      {rounds.length === 0 && <Convocation day={day} me={me} today={todayIso()} />}

      {champ && (champ.winnerPrize || champ.participantPrize) && (
        <section className="card cp-spoils-card">
          <h3>
            Espólios do <Link href={`/campeonatos?ano=${champ.year}`}>{champ.name}</Link>
          </h3>
          {champ.winnerPrize && <p><small className="faint">Campeão:</small> {champ.winnerPrize}</p>}
          {champ.participantPrize && <p><small className="faint">Quem participa:</small> {champ.participantPrize}</p>}
        </section>
      )}

      {winner && (
        <div className="card tn-winner">
          <small>Vencedor do torneio</small>
          <b>{nameOf(winner.playerId)}</b>
          <span>{n(winner.finalVp)} VP na final · {winner.gw} GW e {n(winner.vp)} VP nas preliminares</span>
        </div>
      )}

      {finalists.length > 0 && (
        <section className="card">
          <h2>Final</h2>
          <ol className="tn-final">
            {finalists.map((s) => (
              <li key={s.playerId} className={s.winner ? "win" : undefined}>
                <span>{nameOf(s.playerId)}</span>
                <small>{s.seed}º nas preliminares</small>
                <b>{n(s.finalVp)} VP</b>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="card">
        <h2>Classificação</h2>
        {standings.length === 0 ? (
          <p className="muted">Nenhuma mesa lançada ainda.</p>
        ) : (
          <div className="tn-scroll">
            <table className="tn-table">
              <thead>
                <tr>
                  <th className="num">#</th>
                  <th>Jogador</th>
                  <th className="num" title="Game Wins: mesas vencidas">GW</th>
                  <th className="num" title="Victory Points">VP</th>
                  <th className="num" title="Tournament Points: pontos pela colocação em cada mesa">TP</th>
                  {prelim.map((r) => <th key={r} className="num">R{r}</th>)}
                  {day.finalRound != null && <th className="num">Final</th>}
                </tr>
              </thead>
              <tbody>
                {standings.map((s) => (
                  <tr key={s.playerId} className={s.playerId === me.id ? "me" : undefined}>
                    <td className="num">{s.rank}</td>
                    <td>{nameOf(s.playerId)}{s.winner && <span className="tn-crown" title="Vencedor"> ★</span>}</td>
                    <td className="num">{s.gw}</td>
                    <td className="num">{n(s.vp)}</td>
                    <td className="num">{n(s.tp)}</td>
                    {prelim.map((r) => {
                      const l = s.lines.find((x) => x.round === r);
                      return <td key={r} className="num dim" title={l?.absent ? (l.absent === "desistiu" ? "Desistiu: derrota" : "Ausente: derrota") : l ? `Mesa ${l.tableNumber}, lugar ${l.seat}` : undefined}>{l?.absent ? "D" : l ? `${n(l.vp)}${l.gw ? "★" : ""}` : "—"}</td>;
                    })}
                    {day.finalRound != null && <td className="num">{s.finalist ? n(s.finalVp) : ""}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <details className="lb-legend">
          <summary>O que é cada coluna</summary>
          <p><b>GW</b> (Game Win): mesa vencida, com pelo menos 2 VP e sozinho no topo. <b>VP</b> (Victory Point): 1 por presa eliminada, mais 1 para quem sobra. <b>TP</b> (Tournament Points): pela colocação na mesa, 60, 48, 36, 24 e 12 (mesa de 4 pula o 36). A ordem é GW, depois VP, depois TP. A final não entra nos totais: quem vence a final é o 1º, e os outros finalistas vêm pelo VP da final e pela classificação das preliminares. ★ marca mesa vencida. D é derrota por ausência ou desistência. Empate total é resolvido por sorteio.</p>
        </details>
      </section>

      {me.isOrganizer && (
        <p><a className="btn-ghost" href={`/torneios/${day.id}/relatorio.csv`}>Baixar relatório para a VEKN (CSV)</a></p>
      )}
    </>
  );
}
