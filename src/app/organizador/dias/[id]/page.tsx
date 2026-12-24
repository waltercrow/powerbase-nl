import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { grantAward, revokeAward } from "@/app/actions/awards";
import { deleteGameDay, saveResults, setAbsence, updateGameDay, updateTournament } from "@/app/actions/gamedays";
import { VeknGuide } from "@/components/VeknGuide";
import { CheckinQr } from "@/components/CheckinQr";
import { remindDecks } from "@/app/actions/seating";
import { reopenDay, validateDay } from "@/app/actions/validation";
import { openTable } from "@/app/actions/clock";
import { seatingDrawOn } from "@/lib/settings";
import { DayPartial } from "@/components/DayPartial";
import { loadDayPartial } from "@/lib/dayPartial";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { awardCatalog } from "@/lib/awardCatalog";
import type { AwardDef } from "@/lib/awards";
import { WEEKDAYS, capitalize, longDate, weekday } from "@/lib/dates";
import { winnerOf } from "@/lib/results";
import { AuditList } from "@/components/AuditList";
import { auditRows } from "@/lib/auditQueries";
import { topSeeds } from "@/lib/tournament";
import { loadTournament } from "@/lib/tournamentData";
import { Mesas, type RoundRow } from "./Mesas";

export default async function DiaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  await requireOrganizer();
  const { id } = await params;
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, Number(id)));
  if (!day) notFound();

  const [players, results, awards] = await Promise.all([
    db.select().from(schema.players).where(eq(schema.players.active, true)).orderBy(asc(schema.players.name)),
    db
      .select({ result: schema.results, deckName: schema.decks.name })
      .from(schema.results)
      .leftJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
      .leftJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(eq(schema.results.gameDayId, day.id)),
    db
      .select({ award: schema.playerAwards, playerName: schema.players.name })
      .from(schema.playerAwards)
      .innerJoin(schema.players, eq(schema.players.id, schema.playerAwards.playerId))
      .where(eq(schema.playerAwards.gameDayId, day.id))
      .orderBy(asc(schema.playerAwards.createdAt)),
  ]);
  const [seats, marked, pendingChanges, clocks] = await Promise.all([
    db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, day.id)),
    db.select({ playerId: schema.availability.playerId }).from(schema.availability).where(eq(schema.availability.date, day.date)),
    db
      .select({ id: schema.deckChangeRequests.id })
      .from(schema.deckChangeRequests)
      .innerJoin(schema.results, eq(schema.results.id, schema.deckChangeRequests.resultId))
      .where(and(eq(schema.results.gameDayId, day.id), eq(schema.deckChangeRequests.status, "pendente"))),
    db.select().from(schema.tableClocks).where(eq(schema.tableClocks.gameDayId, day.id)),
  ]);
  const awardByKey = await awardCatalog();
  const drawOn = await seatingDrawOn();
  const partial = await loadDayPartial(day.id);
  const log = await auditRows({ gameDayId: day.id, limit: 100 });
  const isTournament = day.kind === "torneio";
  const tour = isTournament ? await loadTournament(day.id) : null;
  const finalists = tour ? topSeeds(tour.standings.filter((s) => s.rounds > 0), 5) : [];
  const byPlayer = new Map(results.map((r) => [r.result.playerId, r]));
  const nameOf = new Map(players.map((p) => [p.id, p.name]));

  // Partidas da noite, montadas a partir dos lugares.
  const rounds: RoundRow[] = [...new Set(seats.map((x) => x.round))]
    .sort((a, b) => a - b)
    .map((round) => ({
      round,
      tables: [...new Set(seats.filter((x) => x.round === round).map((x) => x.tableNumber))]
        .sort((a, b) => a - b)
        .map((tableNumber) => ({
          tableNumber,
          championId: clocks.find((c) => c.round === round && c.tableNumber === tableNumber)?.championId ?? null,
          ended: clocks.some((c) => c.round === round && c.tableNumber === tableNumber && c.endedAt != null),
          seats: seats
            .filter((x) => x.round === round && x.tableNumber === tableNumber)
            .sort((a, b) => a.seat - b.seat)
            .map((x) => ({ playerId: x.playerId, name: nameOf.get(x.playerId) ?? "?", seat: x.seat, roll: x.roll, vp: x.vp })),
        })),
    }));
  const last = rounds.at(-1);
  const winners = last ? last.tables.map((t) => (t.seats.every((x) => x.vp != null) ? winnerOf(t.seats, t.championId) : null)).filter((x): x is number => x != null) : [];
  const preselect = last
    ? last.tables.flatMap((t) => t.seats.map((x) => x.playerId))
    : [...new Set([...marked.map((m) => m.playerId), ...results.map((r) => r.result.playerId)])].filter((id) => nameOf.has(id));

  // Resumo da noite.
  const played = results.map((r) => ({ ...r.result, name: nameOf.get(r.result.playerId) ?? "?" }));
  const best = [...played].sort((a, b) => b.vp - a.vp || b.gw - a.gw)[0];
  const mostGw = [...played].sort((a, b) => b.gw - a.gw || b.vp - a.vp)[0];
  const tablesPlayed = new Set(seats.filter((x) => x.vp != null).map((x) => `${x.round}-${x.tableNumber}`)).size;
  const pendingDecks = results.filter((r) => r.result.deckVersionId == null).length;
  const awardPlayers = played.length ? players.filter((p) => byPlayer.has(p.id)) : players;

  return (
    <>
      <p className="muted"><Link href="/organizador/dias">Dias de jogo</Link> › {day.date.split("-").reverse().join("/")}</p>
      {isTournament && <span className="tn-badge">Torneio</span>}
      <h1>{isTournament ? day.tournamentName : `${capitalize(WEEKDAYS[weekday(day.date)])}, ${longDate(day.date)}`}</h1>
      {isTournament && <p className="dy-sub">{capitalize(WEEKDAYS[weekday(day.date)])}, {longDate(day.date)}</p>}
      <p className="dy-sub">{day.location || "Local a definir"}{day.notes ? ` · ${day.notes}` : ""}</p>
      <nav className="dy-steps" aria-label="Etapas do dia">
        <a href="#mesas"><b>1</b> Mesas</a>
        <a href="#validar"><b>2</b> Validação</a>
        <a href="#resultados"><b>3</b> Resultados</a>
        <a href="#conquistas"><b>4</b> Conquistas e destaques</a>
      </nav>

      {isTournament && tour && (
        <section className="card dy-sec tn-admin" id="torneio">
          <h2>Torneio</h2>
          <p className="muted">
            {rounds.filter((r) => r.round !== day.finalRound).length} de {day.plannedRounds} rodadas preliminares
            {day.finalRound != null ? ` · final na rodada ${day.finalRound}` : " · final ainda não montada"}
            {tour.standings[0] && !day.finalRound ? ` · lidera ${nameOf.get(tour.standings[0].playerId) ?? "?"}` : ""}
          </p>
          <div className="dy-buttons">
            <Link className="btn-ghost" href={`/torneios/${day.id}`}>Ver classificação do torneio</Link>
            <a className="btn-ghost" href={`/torneios/${day.id}/relatorio.csv`}>Baixar relatório para a VEKN (CSV)</a>{" "}
            <a className="btn-ghost" href={`/torneios/${day.id}/archon.json`} title="Eventos do torneio no formato do Archon da VEKN">Baixar para o Archon (JSON)</a>
          </div>
          <p className="faint">O relatório traz o evento, cada jogador com VEKN ID, GW, VP, TP, a mesa, o lugar e o VP de cada rodada, e a final. Confira os dados antes de mandar para a VEKN pelo Archon ou para o seu Prince.</p>
          {(() => {
            const noVekn = tour.standings.filter((s) => !tour.people.get(s.playerId)?.veknId);
            return noVekn.length > 0 ? (
              <p className="error">Sem VEKN ID: {noVekn.map((s) => tour.people.get(s.playerId)?.name ?? "?").join(", ")}. A VEKN pede o ID de todos os jogadores.</p>
            ) : null;
          })()}
          <VeknGuide date={day.date} />
          <CheckinQr day={day} />
          <details className="card">
            <summary>Ausências e desistências ({tour.absences.length})</summary>
            <p className="faint">Quem não se senta até 15 minutos depois do início, ou sai do torneio, conta derrota na rodada: 0 VP, 0 TP e sem GW (regras 3.1.4 e 3.3).</p>
            {tour.absences.length > 0 && (
              <ul className="dy-abs">
                {tour.absences.map((a) => (
                  <li key={`${a.round}-${a.playerId}`}>
                    {a.round}ª rodada · {tour.people.get(a.playerId)?.name ?? "?"} · {a.kind === "desistiu" ? "desistiu" : "ausente"}
                    <form action={setAbsence}>
                      <input type="hidden" name="gameDayId" value={day.id} />
                      <input type="hidden" name="round" value={a.round} />
                      <input type="hidden" name="playerId" value={a.playerId} />
                      <input type="hidden" name="kind" value="" />
                      <button type="submit" className="linklike">Tirar</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <form action={setAbsence} className="row">
              <input type="hidden" name="gameDayId" value={day.id} />
              <label>Rodada
                <select name="round" defaultValue={Math.max(1, ...tour.rounds)}>
                  {Array.from({ length: Math.max(day.plannedRounds + 1, ...tour.rounds) }, (_, i) => i + 1).map((r) => <option key={r} value={r}>{r}ª</option>)}
                </select>
              </label>
              <label>Jogador
                <select name="playerId" required defaultValue="">
                  <option value="" disabled>Escolha</option>
                  {[...tour.people.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}
                </select>
              </label>
              <label>O que houve
                <select name="kind" defaultValue="ausente">
                  <option value="ausente">Ausente (atraso de 15 min)</option>
                  <option value="desistiu">Desistiu do torneio</option>
                </select>
              </label>
              <button type="submit" className="secondary">Marcar derrota</button>
            </form>
          </details>
          <details>
            <summary>Ajustes do torneio</summary>
            <ActionForm action={updateTournament} submitLabel="Salvar torneio">
              <input type="hidden" name="id" value={day.id} />
              <input type="hidden" name="kind" value="torneio" />
              <div className="row">
                <label>Nome do torneio <input name="tournamentName" defaultValue={day.tournamentName} required maxLength={120} /></label>
                <label>ID do evento na VEKN <input name="veknEventId" defaultValue={day.veknEventId} inputMode="numeric" placeholder="ex.: 12345" /></label>
                <label>Rodadas preliminares <input name="plannedRounds" type="number" min={2} max={10} defaultValue={day.plannedRounds} /></label>
                <label>
                  Rodada final
                  <select name="finalRound" defaultValue={day.finalRound ?? ""}>
                    <option value="">Ainda não</option>
                    {rounds.map((r) => <option key={r.round} value={r.round}>{r.round}ª partida</option>)}
                  </select>
                </label>
              </div>
              <div className="row">
                <label>Prêmio do vencedor <textarea name="winnerPrize" defaultValue={day.winnerPrize} maxLength={300} /></label>
                <label>Prêmio dos participantes <textarea name="participantPrize" defaultValue={day.participantPrize} maxLength={300} /></label>
              </div>
              <label><input type="checkbox" name="multiDeck" defaultChecked={day.multiDeck} /> Multi-deck: cada jogador pode trocar de deck entre as rodadas (anuncie antes, regra 3.1.5)</label>
              <label><input type="checkbox" name="seatingDraw" defaultChecked={day.seatingDraw} /> Sortear os lugares ao montar as mesas</label>
              <p className="faint">Desligado, você monta as mesas na ordem que quiser (hoje só temos um lugar para jogar). Ligado, o site embaralha os lugares a cada rodada.</p>
            </ActionForm>
            <ActionForm action={updateTournament} submitLabel="Voltar para dia de jogo comum">
              <input type="hidden" name="id" value={day.id} />
              <input type="hidden" name="kind" value="jogo" />
              <input type="hidden" name="tournamentName" value={day.tournamentName} />
              <input type="hidden" name="veknEventId" value={day.veknEventId} />
              <input type="hidden" name="plannedRounds" value={day.plannedRounds} />
            </ActionForm>
          </details>
        </section>
      )}

      <section className="card dy-sec" id="mesas">
        <h2>Mesas</h2>
        <p className="muted">
          {isTournament
            ? "Monte as mesas de cada rodada e lance o VP. A classificação do torneio sai das mesas."
            : drawOn
              ? "Sorteie os lugares de cada partida, ou abra uma mesa e monte à mão. O site calcula quem venceu a mesa e soma os resultados do dia."
              : "As mesas são montadas na tela Jogar: qualquer jogador abre a mesa e senta cada um no seu lugar. Daqui você acompanha e corrige o VP."}
        </p>
        {!isTournament && (
          <form action={openTable} className="dy-buttons">
            <input type="hidden" name="gameDayId" value={day.id} />
            <button type="submit">Abrir uma mesa neste dia</button>
          </form>
        )}
        <Mesas
          allowDraw={drawOn || isTournament}
          key={rounds.length}
          dayId={day.id}
          players={players.map((p) => ({ id: p.id, name: p.name }))}
          preselect={preselect}
          rounds={rounds}
          winners={winners}
          tournament={isTournament ? { draw: day.seatingDraw, finalists, finalRound: day.finalRound } : undefined}
        />
      </section>

      <section className="card dy-sec" id="validar">
        <h2>Validação</h2>
        <p className="muted">
          Cada mesa entra no placar oficial quando você valida. Os jogadores encerram a mesa e mandam para cá; você confere e valida na tela da mesa.
        </p>
        {partial && partial.tables.some((t) => t.state === "encerrada" && !t.validated) && (
          <ul className="dy-queue">
            {partial.tables
              .filter((t) => t.state === "encerrada" && !t.validated)
              .map((t) => (
                <li key={`${t.round}-${t.tableNumber}`}>
                  <span>
                    <b>{t.round}ª partida, mesa {t.tableNumber}</b>
                    <small>{t.players.map((p) => `${p.name.split(" ")[0]} ${String(p.vp).replace(".", ",")}`).join(" · ")}</small>
                  </span>
                  <em className="pc-state encerrada">{t.submitted ? "Enviada" : "Encerrada"}</em>
                  <Link className="btn-ghost" href={`/mesa/${day.id}/${t.round}/${t.tableNumber}`}>Conferir e validar</Link>
                </li>
              ))}
          </ul>
        )}
        {partial && (partial.tables.length > 0 || partial.standings.length > 0) ? (
          <DayPartial data={partial} />
        ) : (
          <p className="faint">A parcial aparece quando a primeira partida for publicada ou houver resultado lançado.</p>
        )}
        <div className="dy-buttons">
          <Link className="btn-ghost" href={`/mesa/${day.id}`}>Abrir a parcial (tela para os jogadores)</Link>
        </div>
        {day.validatedAt && !partial?.tables.some((t) => !t.validated) ? (
          <div className="pc-valid">
            <p>
              <b>Validado em {day.validatedAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.</b> Os resultados estão no placar oficial e as mesas ficaram congeladas.
            </p>
            <details>
              <summary>Reabrir para correção</summary>
              <ActionForm action={reopenDay} submitLabel="Tirar do placar oficial e reabrir">
                <input type="hidden" name="gameDayId" value={day.id} />
                <label>
                  Motivo (fica no registro)
                  <textarea name="reason" required minLength={3} maxLength={200} rows={2} placeholder="ex.: VP da mesa 2 lançado errado" />
                </label>
              </ActionForm>
            </details>
          </div>
        ) : (
          <ActionForm action={validateDay} submitLabel="Validar todas as mesas encerradas">
            <input type="hidden" name="gameDayId" value={day.id} />
            <p className="faint">
              {partial?.openTables
                ? `Ainda ${partial.openTables === 1 ? "há 1 mesa" : `há ${partial.openTables} mesas`} sem resultado. Encerre todas antes de validar.`
                : "Atalho para validar de uma vez tudo o que falta. Ao validar, as mesas entram no leaderboard, nas páginas dos jogadores e na retrospectiva, e cada jogador recebe o aviso no sininho."}
            </p>
          </ActionForm>
        )}
      </section>

      {played.length > 0 && (
        <section className="card dy-sec dy-summary">
          <h2>Resumo da noite</h2>
          <div className="dy-stats">
            <div><small>Melhor da noite</small><b>{best.name}</b><span>{String(best.vp).replace(".", ",")} VP · {best.gw} GW</span></div>
            <div><small>Mais vitórias de mesa</small><b>{mostGw.gw ? mostGw.name : "Ninguém"}</b><span>{mostGw.gw} GW</span></div>
            <div><small>Jogadores</small><b>{played.length}</b><span>{tablesPlayed ? `${tablesPlayed} mesas lançadas` : "totais lançados à mão"}</span></div>
            <div><small>Deck pendente</small><b>{pendingDecks}</b><span>{pendingChanges.length ? <Link href="/organizador/pedidos">{pendingChanges.length} pedido(s) de troca</Link> : "sem pedidos de troca"}</span></div>
          </div>
          <div className="dy-buttons">
            {pendingDecks > 0 && (
              <ActionForm action={remindDecks} submitLabel={`Lembrar ${pendingDecks === 1 ? "1 jogador" : `${pendingDecks} jogadores`} de informar o deck`}>
                <input type="hidden" name="gameDayId" value={day.id} />
              </ActionForm>
            )}
          </div>
        </section>
      )}

      <details className="card dy-sec" id="resultados" open={!rounds.length}>
      <summary><h2>{rounds.length ? "Ajustar totais à mão" : "Resultados"}</h2></summary>

      <ActionForm action={saveResults} submitLabel="Salvar resultados">
        <input type="hidden" name="gameDayId" value={day.id} />
        <p className="muted">
          {rounds.length
            ? "Estes totais vêm das mesas. Mude aqui só para corrigir; um VP lançado de novo numa mesa refaz o total do jogador."
            : "Se não sortearam as mesas pelo site, lance aqui os totais de quem jogou. Mesas em branco ou 0 tira o jogador do dia. VP aceita meio ponto (2,5)."}
        </p>
        <table className="dy-results">
          <thead>
            <tr><th>Jogador</th><th className="num">Mesas</th><th className="num">VP</th><th className="num">GW</th><th className="num" title="Tournament Points, calculados pelas mesas">TP</th><th>Deck (o jogador informa)</th></tr>
          </thead>
          <tbody>
            {players.map((p) => {
              const r = byPlayer.get(p.id);
              return (
                <tr key={p.id} className={r ? "played" : undefined}>
                  <td>{p.name}</td>
                  <td className="num" data-label="Mesas"><input className="small" name={`tables_${p.id}`} aria-label={`Mesas de ${p.name}`} inputMode="numeric" defaultValue={r?.result.tables ?? ""} /></td>
                  <td className="num" data-label="VP"><input className="small" name={`vp_${p.id}`} aria-label={`VP de ${p.name}`} inputMode="decimal" defaultValue={r ? String(r.result.vp).replace(".", ",") : ""} /></td>
                  <td className="num" data-label="GW"><input className="small" name={`gw_${p.id}`} aria-label={`GW de ${p.name}`} inputMode="numeric" defaultValue={r?.result.gw ?? ""} /></td>
                  <td className="num dim" data-label="TP">{r?.result.tp ? String(r.result.tp).replace(".", ",") : "—"}</td>
                  <td className="dy-deck">{r?.deckName ?? <span className="muted">{r ? "deck pendente" : ""}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ActionForm>
      </details>

      {(["conquista", "destaque"] as const).map((kind) => {
        const list = awards.filter((a) => awardByKey.get(a.award.award)?.kind === kind);
        const options: AwardDef[] = [...awardByKey.values()].filter((a) => a.kind === kind && a.active);
        return (
          <section key={kind} className="card awards-admin" id={kind === "conquista" ? "conquistas" : "destaques"}>
            <h2>{kind === "conquista" ? "Conquistas" : "Destaques do dia"}</h2>
            <p className="muted">
              {kind === "conquista"
                ? "Marcos raros ou primeiras vezes. Cada jogador ganha cada conquista uma vez só."
                : "Jogadas marcantes da noite, para relembrar na retrospectiva do fim do ano."}
            </p>
            {kind === "conquista" && erro === "repetida" && <p className="error">Esse jogador já tem essa conquista.</p>}
            {kind === "destaque" && erro === "detalhe" && <p className="error">Descreva o lance no detalhe.</p>}
            {list.length > 0 && (
              <ul className="awards-given">
                {list.map(({ award, playerName }) => (
                  <li key={award.id}>
                    <i className={kind === "conquista" ? "seal" : "spark"} />
                    <span>
                      <strong>{awardByKey.get(award.award)?.name ?? award.award}</strong> · {playerName}
                      {award.note && <small> · {award.note}</small>}
                    </span>
                    <form action={revokeAward}>
                      <input type="hidden" name="id" value={award.id} />
                      <input type="hidden" name="gameDayId" value={day.id} />
                      <button className="secondary" type="submit">Desfazer</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <form action={grantAward} className="row">
              <input type="hidden" name="gameDayId" value={day.id} />
              <label>
                Jogador
                <select name="playerId" required defaultValue="">
                  <option value="" disabled>Escolha</option>
                  {awardPlayers.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label>
                {kind === "conquista" ? "Conquista" : "Jogada"}
                <select name="award" required defaultValue="">
                  <option value="" disabled>Escolha</option>
                  {options.map((a) => (
                    <option key={a.key} value={a.key}>{a.name}: {a.how}</option>
                  ))}
                </select>
              </label>
              <label>
                Detalhe {kind === "conquista" ? "(opcional)" : ""}
                <input name="note" maxLength={200} placeholder={kind === "conquista" ? "ex.: mesa 2, com Tremere" : "ex.: Govern em cadeia e duas eliminações"} />
              </label>
              <button type="submit">{kind === "conquista" ? "Dar conquista" : "Registrar destaque"}</button>
            </form>
          </section>
        );
      })}

      <details className="card">
        <summary>Editar data e local</summary>
        <ActionForm action={updateGameDay} submitLabel="Salvar">
          <input type="hidden" name="id" value={day.id} />
          <div className="row">
            <label>Data <input type="date" name="date" defaultValue={day.date} required /></label>
            <label>Local <input name="location" defaultValue={day.location} /></label>
            <label>Observações <input name="notes" defaultValue={day.notes} /></label>
          </div>
        </ActionForm>
      </details>

      {!isTournament && (
        <details className="card">
          <summary>Transformar em torneio</summary>
          <ActionForm action={updateTournament} submitLabel="Transformar em torneio">
            <input type="hidden" name="id" value={day.id} />
            <input type="hidden" name="kind" value="torneio" />
            <div className="row">
              <label>Nome do torneio <input name="tournamentName" required maxLength={120} defaultValue={day.tournamentName} /></label>
              <label>ID do evento na VEKN (opcional) <input name="veknEventId" inputMode="numeric" defaultValue={day.veknEventId} /></label>
              <label>Rodadas preliminares <input name="plannedRounds" type="number" min={2} max={10} defaultValue={day.plannedRounds} /></label>
            </div>
            <div className="row">
              <label>Prêmio do vencedor <textarea name="winnerPrize" maxLength={300} /></label>
              <label>Prêmio dos participantes <textarea name="participantPrize" maxLength={300} /></label>
            </div>
            <label><input type="checkbox" name="multiDeck" /> Multi-deck (anuncie antes, regra 3.1.5)</label>
            <p className="faint">O sorteio de lugares começa desligado. Dá para ligar depois nos ajustes do torneio.</p>
            <VeknGuide date={day.date} />
          </ActionForm>
        </details>
      )}

      <details className="card">
        <summary>Registro desta noite ({log.length})</summary>
        <AuditList rows={log} showDay={false} />
        <a href={`/organizador/registro?dia=${day.id}`} className="faint">Ver no registro de ações</a>
      </details>

      <details className="card dy-danger">
        <summary>Apagar este dia de jogo</summary>
        <form action={deleteGameDay}>
          <input type="hidden" name="id" value={day.id} />
          <p className="muted">Apaga o dia de tudo: mesas, resultados do placar, conquistas e destaques, o dia no calendário e os avisos dele no sininho de todo mundo. Não dá para desfazer.</p>
          <label><input type="checkbox" name="confirm" /> Confirmo que quero apagar este dia e tudo o que foi lançado nele</label>
          <button className="danger" type="submit">Apagar dia de jogo</button>
        </form>
      </details>
    </>
  );
}
