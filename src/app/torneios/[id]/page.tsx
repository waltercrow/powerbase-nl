import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlayer } from "@/lib/auth";
import { WEEKDAYS, capitalize, longDate, weekday } from "@/lib/dates";
import { loadTournament } from "@/lib/tournamentData";
import { championshipOfDay } from "@/lib/championships";
import { Convocation } from "@/components/Convocation";
import { todayIso } from "@/lib/dates";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { submitTournamentDeck } from "@/app/actions/decks";
import { ActionForm } from "@/components/ActionForm";
import { cryptInfo } from "@/lib/cardInfo";
import { loadTournamentDecks } from "@/lib/tournamentDecks";
import { tournamentMeta } from "@/lib/tournamentMeta";

export const metadata = { title: "Torneio · Powerbase NL" };
export const dynamic = "force-dynamic";

const n = (v: number | null | undefined) => (v == null ? "—" : String(v).replace(".", ","));

/** Classificação de um torneio: preliminares por GW, VP e TP, e a final. */
export default async function TorneioPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlayer();
  const t = await loadTournament(Number((await params).id));
  if (!t) notFound();
  const { day, standings, people, rounds, finished } = t;
  const db = await getDb();
  const [mySignup] = await db
    .select()
    .from(schema.eventSignups)
    .where(and(eq(schema.eventSignups.gameDayId, day.id), eq(schema.eventSignups.playerId, me.id)));
  const myDecks = mySignup && !finished && rounds.length === 0
    ? await db.select({ id: schema.decks.id, name: schema.decks.name }).from(schema.decks).where(eq(schema.decks.playerId, me.id)).orderBy(desc(schema.decks.createdAt))
    : [];
  const deliveredName = mySignup?.deckVersionId
    ? (
        await db
          .select({ name: schema.decks.name })
          .from(schema.deckVersions)
          .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
          .where(eq(schema.deckVersions.id, mySignup.deckVersionId))
      )[0]?.name
    : null;
  // Lista fechada: os decks do torneio só abrem para todos no fim. O organizador vê quem já entregou.
  const tDecks = finished ? await loadTournamentDecks(day.id) : [];
  const delivered = me.isOrganizer && !finished ? (await db.select().from(schema.eventSignups).where(eq(schema.eventSignups.gameDayId, day.id))).filter((s) => s.deckVersionId) : [];
  const clans = finished && tDecks.length ? await cryptInfo([...new Set(tDecks.flatMap((d) => d.cards.filter((c) => c.kind === "Crypt").map((c) => c.id)))]) : new Map();
  const meta = finished && tDecks.length ? tournamentMeta(tDecks, (id) => clans.get(id)?.clan ?? "") : null;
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

      {mySignup && !finished && (
        <section className="card tn-deck">
          <h3>Meu deck para o torneio</h3>
          {deliveredName ? <p>Entregue: <b>{deliveredName}</b>. Ninguém vê a lista até o fim do torneio.</p> : <p className="faint">Entregue o deck antes do torneio. A lista fica fechada: só o organizador vê, e os outros jogadores só depois do fim.</p>}
          {rounds.length === 0 && myDecks.length > 0 && (
            <ActionForm action={submitTournamentDeck} submitLabel={deliveredName ? "Trocar o deck entregue" : "Entregar este deck"}>
              <input type="hidden" name="gameDayId" value={day.id} />
              <label>
                Deck
                <select name="deckId" required defaultValue="">
                  <option value="" disabled>Escolha</option>
                  {myDecks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
            </ActionForm>
          )}
          {rounds.length === 0 && myDecks.length === 0 && <p className="faint">Importe um deck em <Link href="/meus-decks">Meus decks</Link> para entregar.</p>}
        </section>
      )}

      {me.isOrganizer && !finished && (
        <p className="faint">Decks entregues antes do torneio: {delivered.length}{delivered.length ? ` (${delivered.map((s) => nameOf(s.playerId).split(" ")[0]).join(", ")})` : ""}.</p>
      )}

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

      {finished && tDecks.length > 0 && (
        <section className="card">
          <h2>Decks do torneio</h2>
          <ul className="tn-decks">
            {[...tDecks]
              .sort((a, b) => (standings.find((s) => s.playerId === a.playerId)?.rank ?? 99) - (standings.find((s) => s.playerId === b.playerId)?.rank ?? 99))
              .map((d) => (
                <li key={d.playerId} className={winner?.playerId === d.playerId ? "win" : undefined}>
                  <span>{standings.find((s) => s.playerId === d.playerId)?.rank ?? "–"}º {nameOf(d.playerId)}</span>
                  {d.isPrivate ? <b>{d.name}</b> : <Link href={`/jogadores/${d.playerId}?deck=${d.deckId}`}>{d.name}</Link>}
                  {d.archetype && <small>{d.archetype}</small>}
                </li>
              ))}
          </ul>
        </section>
      )}

      {meta && (
        <section className="card tn-meta">
          <h2>Meta do torneio</h2>
          <div className="tn-meta-grid">
            <div>
              <h4>Clãs</h4>
              <ul>{meta.clans.map((c) => <li key={c.label}><span>{c.label}</span><b>{c.decks}</b></li>)}</ul>
            </div>
            {meta.archetypes.length > 0 && (
              <div>
                <h4>Arquétipos</h4>
                <ul>{meta.archetypes.map((c) => <li key={c.label}><span>{c.label}</span><b>{c.decks}</b></li>)}</ul>
              </div>
            )}
            <div>
              <h4>Cartas mais usadas</h4>
              <ul>{meta.cards.map((c) => <li key={c.label}><Link href={`/grimorio?carta=${encodeURIComponent(c.label)}`}>{c.label}</Link><b>{c.decks} decks</b></li>)}</ul>
            </div>
          </div>
        </section>
      )}

      {me.isOrganizer && (
        <p>
          <a className="btn-ghost" href={`/torneios/${day.id}/relatorio.csv`}>Baixar relatório para a VEKN (CSV)</a>{" "}
          <a className="btn-ghost" href={`/torneios/${day.id}/archon.json`}>Baixar para o Archon (JSON)</a>
        </p>
      )}
    </>
  );
}
