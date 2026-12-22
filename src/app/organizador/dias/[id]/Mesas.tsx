"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { deleteRound, publishRound, saveTableVp } from "@/app/actions/seating";
import { ActionForm } from "@/components/ActionForm";
import { orderByRolls, rollD30, settleTies, shuffle, tableSizes, tableWinner, ties, type Roll } from "@/lib/seating";

export type SeatRow = { playerId: number; name: string; seat: number; roll: number | null; vp: number | null };
export type RoundRow = { round: number; tables: { tableNumber: number; championId: number | null; ended: boolean; seats: SeatRow[] }[] };

type DraftTable = { chooser: number | null; rolls: Roll[]; slot: number | null };

const fmt = (v: number) => String(v).replace(".", ",");

export function Mesas({
  dayId,
  players,
  preselect,
  rounds,
  winners,
  tournament,
  allowDraw = true,
}: {
  dayId: number;
  /** Sorteio desligado nas configurações (e fora de torneio): as mesas são montadas na tela Jogar. */
  allowDraw?: boolean;
  players: { id: number; name: string }[];
  preselect: number[];
  rounds: RoundRow[];
  winners: number[];
  /** Torneio: lugares à mão (ou sorteio simples, se ligado) e os 5 primeiros para a final. */
  tournament?: { draw: boolean; finalists: number[]; finalRound: number | null };
}) {
  const nameOf = useMemo(() => new Map(players.map((p) => [p.id, p.name])), [players]);
  const nextRound = (rounds.at(-1)?.round ?? 0) + 1;
  const [building, setBuilding] = useState(rounds.length === 0 && allowDraw);
  const [selected, setSelected] = useState<Set<number>>(new Set(preselect));
  const [single, setSingle] = useState(false);
  const [draft, setDraft] = useState<DraftTable[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [manual, setManual] = useState<number[][] | null>(null);
  const [isFinal, setIsFinal] = useState(false);
  const [autoDraw, setAutoDraw] = useState(false);

  const n = selected.size;
  const sizes = single ? (n >= 3 && n <= 6 ? [n] : null) : tableSizes(n);
  const toggle = (id: number) => {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setSelected(s);
    setDraft(null);
    setManual(null);
  };

  const draw = () => {
    if (!sizes) return;
    const present = winners.filter((w) => selected.has(w));
    const rest = shuffle([...selected].filter((id) => !present.includes(id)));
    const tables: number[][] = sizes.map(() => []);
    // Um vencedor por mesa, quando houver mais de um.
    present.forEach((w, i) => tables[i % tables.length].push(w));
    for (const id of rest) {
      const t = tables.findIndex((tb, i) => tb.length < sizes[i]);
      tables[t].push(id);
    }
    setDraft(
      tables.map((ids) => {
        const chooser = ids.find((id) => present.includes(id)) ?? null;
        return { chooser, rolls: ids.filter((id) => id !== chooser).map((playerId) => ({ playerId, rolls: [] })), slot: null };
      }),
    );
  };

  // "Mesmos jogadores": já sorteia as mesas assim que o sorteio abre.
  useEffect(() => {
    if (!autoDraw || !building) return;
    setAutoDraw(false);
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDraw, building]);
  const lastPlayers = rounds.at(-1)?.tables.flatMap((t) => t.seats.map((s) => s.name.split(" ")[0])) ?? [];
  const startBuild = (same: boolean) => {
    setAsking(false);
    setSelected(new Set(preselect));
    setDraft(null);
    setBuilding(true);
    if (same) setAutoDraw(true);
  };

  /** Torneio: monta as mesas na ordem marcada (ou sorteada) para o organizador ajustar. */
  const buildManual = () => {
    if (!sizes) return;
    const order = tournament?.draw ? shuffle([...selected]) : [...selected];
    const out: number[][] = [];
    let k = 0;
    for (const size of sizes) {
      out.push(order.slice(k, k + size));
      k += size;
    }
    setManual(out);
  };
  const moveSeat = (ti: number, i: number, dir: -1 | 1) => {
    const t = [...manual![ti]];
    const j = i + dir;
    if (j < 0 || j >= t.length) return;
    [t[i], t[j]] = [t[j], t[i]];
    setManual(manual!.map((x, k) => (k === ti ? t : x)));
  };
  const moveTable = (ti: number, id: number, to: number) => {
    setManual(manual!.map((x, k) => (k === ti ? x.filter((y) => y !== id) : k === to ? [...x, id] : x)));
  };
  const manualOk = manual != null && manual.every((t) => t.length >= 3 && t.length <= 6);
  const manualPayload = manual ? JSON.stringify(manual.map((t) => ({ seats: t.map((id) => ({ playerId: id, roll: null })) }))) : "[]";

  const setTable = (i: number, t: DraftTable) => setDraft(draft!.map((x, k) => (k === i ? t : x)));
  const setRoll = (ti: number, playerId: number, idx: number, v: string) => {
    const t = draft![ti];
    const num = Math.max(0, Math.min(30, Math.floor(Number(v) || 0)));
    setTable(ti, {
      ...t,
      rolls: t.rolls.map((r) => (r.playerId === playerId ? { ...r, rolls: [...r.rolls.slice(0, idx), ...(num ? [num] : [])] } : r)),
    });
  };
  const rollMissing = (ti: number) => {
    const t = draft![ti];
    const filled = t.rolls.map((r) => (r.rolls.length ? r : { ...r, rolls: [rollD30()] }));
    setTable(ti, { ...t, rolls: settleTies(filled) });
  };

  const tableState = (t: DraftTable) => {
    const missing = t.rolls.filter((r) => !r.rolls.length).length;
    const tied = missing ? [] : ties(t.rolls);
    const order = !missing && !tied.length ? orderByRolls(t.rolls).map((r) => r.playerId) : null;
    const done = order != null && (t.chooser == null || t.slot != null);
    const seats = order ? (t.chooser != null && t.slot != null ? [...order.slice(0, t.slot), t.chooser, ...order.slice(t.slot)] : order) : null;
    return { missing, tied, order, done, seats };
  };
  const allDone = draft?.every((t) => tableState(t).done) ?? false;
  const payload = draft
    ? JSON.stringify(
        draft.map((t) => {
          const st = tableState(t);
          return { seats: (st.seats ?? []).map((id) => ({ playerId: id, roll: id === t.chooser ? null : (t.rolls.find((r) => r.playerId === id)?.rolls[0] ?? null) })) };
        }),
      )
    : "[]";

  return (
    <div className="ms">
      {rounds.map((r) => (
        <section key={r.round} className="ms-round">
          <header>
            <h3>{tournament ? (tournament.finalRound === r.round ? "Final" : `${r.round}ª rodada`) : `${r.round}ª partida`}</h3>
            {r.tables.length > 1 && (
              <Link href={`/mesa/${dayId}/${r.round}`} className="btn-ghost">Ver as {r.tables.length} mesas juntas</Link>
            )}
            <form action={deleteRound}>
              <input type="hidden" name="gameDayId" value={dayId} />
              <input type="hidden" name="round" value={r.round} />
              <button className="linklike danger" type="submit">Apagar esta partida</button>
            </form>
          </header>
          <div className="ms-tables">
            {r.tables.map((t) => {
              const scored = t.seats.every((s) => s.vp != null);
              const w = scored ? (t.championId != null && t.seats.some((s) => s.playerId === t.championId) ? t.championId : tableWinner(t.seats)) : null;
              return (
                <div key={t.tableNumber} className="ms-table">
                  <div className="ms-table-head">
                    <b>Mesa {t.tableNumber}</b>
                    <Link href={`/mesa/${dayId}/${r.round}/${t.tableNumber}`} className="btn-ghost">Abrir tela da mesa e relógio</Link>
                  </div>
                  <ActionForm action={saveTableVp} submitLabel={scored ? "Atualizar VP" : "Salvar VP da mesa"}>
                    <input type="hidden" name="gameDayId" value={dayId} />
                    <input type="hidden" name="round" value={r.round} />
                    <input type="hidden" name="tableNumber" value={t.tableNumber} />
                    <ol className="ms-seats">
                      {t.seats.map((s) => (
                        <li key={s.playerId} className={w === s.playerId ? "win" : undefined}>
                          <span className="ms-pos">{s.seat}º</span>
                          <span className="ms-name">
                            {s.name}
                            <small>{s.roll != null ? `d30: ${s.roll}` : tournament ? "" : "escolheu o lugar"}{w === s.playerId ? " · venceu a mesa" : ""}</small>
                          </span>
                          <label className="ms-vp">
                            VP
                            <input name={`vp_${s.playerId}`} inputMode="decimal" defaultValue={s.vp != null ? fmt(s.vp) : ""} placeholder="0" />
                          </label>
                        </li>
                      ))}
                    </ol>
                    <label className="ms-champ">
                      Campeão da mesa
                      <select name="champion" defaultValue={t.championId ?? ""}>
                        <option value="">Pela conta de VP (2 ou mais e sozinho no topo)</option>
                        {t.seats.map((s) => (
                          <option key={s.playerId} value={s.playerId}>{s.name}</option>
                        ))}
                      </select>
                    </label>
                  </ActionForm>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {!allowDraw ? null : !building ? (
        <button type="button" onClick={() => setAsking(true)}>
          {tournament ? `+ Montar a ${nextRound}ª rodada` : `+ Sortear a ${nextRound}ª partida`}
        </button>
      ) : (
        <section className="ms-new">
          <h3>{tournament ? `Montar a ${nextRound}ª rodada` : `Sortear a ${nextRound}ª partida`}</h3>
          <p className="muted">
            {tournament
              ? tournament.draw
                ? "Torneio: o site sorteia os lugares; depois dá para ajustar à mão."
                : "Torneio: você monta as mesas e a ordem dos lugares à mão. O sorteio pelo site está desligado nas configurações do torneio."
              : nextRound === 1
              ? "Todos rolam o d30: o menor número senta em 1º e o maior em último. Empate: os empatados rolam de novo."
              : "Quem venceu a mesa na partida anterior escolhe o lugar. Os outros rolam o d30 e ficam em ordem; por último o vencedor escolhe entre quem senta."}
          </p>

          {tournament && tournament.finalists.length >= 3 && (
            <button
              type="button"
              className="secondary ms-final-btn"
              onClick={() => {
                setSelected(new Set(tournament.finalists));
                setSingle(true);
                setIsFinal(true);
                setManual(null);
              }}
            >
              Montar a final com os {tournament.finalists.length} primeiros
            </button>
          )}
          <p className="ms-label">Quem joga ({n})</p>
          <div className="ms-pick">
            {players.map((p) => (
              <label key={p.id} className={selected.has(p.id) ? "on" : undefined}>
                <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
                {p.name}
                {winners.includes(p.id) && <small> · venceu a anterior</small>}
              </label>
            ))}
          </div>
          {n >= 3 && n <= 6 && (
            <label className="ms-single">
              <input type="checkbox" checked={single} onChange={(e) => { setSingle(e.target.checked); setDraft(null); }} /> Uma mesa só com {n} jogadores
            </label>
          )}
          {!sizes ? (
            <p className="msg error">
              {n < 4
                ? "Marque pelo menos 4 jogadores (ou 3, numa mesa só)."
                : `Com ${n} jogadores não fecham mesas de 4 e 5. ${n <= 6 ? "Jogue numa mesa só, ou deixe alguém de fora nesta partida." : "Deixe alguém de fora nesta partida, ou chame mais um jogador."}`}
            </p>
          ) : (
            <div className="ms-actions">
              <span className="muted">{sizes.length === 1 ? `1 mesa de ${sizes[0]}` : `${sizes.length} mesas: ${sizes.join(" e ")}`}</span>
              {tournament ? (
                <button type="button" onClick={buildManual}>
                  {tournament.draw ? (manual ? "Sortear os lugares de novo" : "Sortear os lugares") : manual ? "Recomeçar as mesas" : "Montar as mesas"}
                </button>
              ) : (
                <button type="button" onClick={draw}>{draft ? "Sortear as mesas de novo" : "Sortear as mesas"}</button>
              )}
              {rounds.length > 0 && <button type="button" className="secondary" onClick={() => { setBuilding(false); setDraft(null); }}>Cancelar</button>}
            </div>
          )}

          {tournament && manual && (
            <>
              <div className="ms-tables">
                {manual.map((t, ti) => (
                  <div key={ti} className="ms-table">
                    <b>Mesa {ti + 1}</b>
                    <ol className="ms-seats preview ms-manual">
                      {t.map((id, i) => (
                        <li key={id}>
                          <span className="ms-pos">{i + 1}º</span>
                          <span className="ms-name">{nameOf.get(id)}</span>
                          <span className="ms-move">
                            <button type="button" className="secondary" aria-label={`Subir ${nameOf.get(id)}`} disabled={i === 0} onClick={() => moveSeat(ti, i, -1)}>↑</button>
                            <button type="button" className="secondary" aria-label={`Descer ${nameOf.get(id)}`} disabled={i === t.length - 1} onClick={() => moveSeat(ti, i, 1)}>↓</button>
                            {manual.length > 1 && (
                              <select aria-label={`Mesa de ${nameOf.get(id)}`} value={ti} onChange={(e) => moveTable(ti, id, Number(e.target.value))}>
                                {manual.map((_, k) => (
                                  <option key={k} value={k}>Mesa {k + 1}</option>
                                ))}
                              </select>
                            )}
                          </span>
                        </li>
                      ))}
                    </ol>
                    {(t.length < 3 || t.length > 6) && <p className="msg error">A mesa precisa ter de 3 a 6 jogadores.</p>}
                  </div>
                ))}
              </div>
              {manualOk && (
                <ActionForm action={publishRound} submitLabel={`Publicar a ${isFinal ? "final" : `${nextRound}ª rodada`} e avisar os jogadores`}>
                  <input type="hidden" name="gameDayId" value={dayId} />
                  <input type="hidden" name="round" value={nextRound} />
                  <input type="hidden" name="payload" value={manualPayload} />
                  <label className="ms-single">
                    <input type="checkbox" name="final" checked={isFinal} onChange={(e) => setIsFinal(e.target.checked)} /> Esta é a mesa final do torneio
                  </label>
                </ActionForm>
              )}
            </>
          )}

          {!tournament && draft && (
            <>
              <div className="ms-tables">
                {draft.map((t, ti) => {
                  const st = tableState(t);
                  return (
                    <div key={ti} className="ms-table">
                      <b>Mesa {ti + 1}</b>
                      <p className="ms-label">Dados (d30)</p>
                      <ul className="ms-rolls">
                        {t.rolls.map((r) => {
                          const tiedHere = st.tied.some((g) => g.includes(r.playerId));
                          return (
                            <li key={r.playerId}>
                              <span>{nameOf.get(r.playerId)}</span>
                              {[...r.rolls, ...(tiedHere || !r.rolls.length ? [undefined] : [])].map((v, idx) => (
                                <input
                                  key={idx}
                                  aria-label={idx ? `Desempate ${idx} de ${nameOf.get(r.playerId)}` : `d30 de ${nameOf.get(r.playerId)}`}
                                  className={idx ? "tie" : undefined}
                                  inputMode="numeric"
                                  value={v ?? ""}
                                  placeholder={idx ? "de novo" : "1-30"}
                                  onChange={(e) => setRoll(ti, r.playerId, idx, e.target.value)}
                                />
                              ))}
                            </li>
                          );
                        })}
                      </ul>
                      {(st.missing > 0 || st.tied.length > 0) && (
                        <button type="button" className="secondary" onClick={() => rollMissing(ti)}>
                          {st.missing ? "Rolar o d30 no site para quem falta" : "Rolar o desempate no site"}
                        </button>
                      )}
                      {st.tied.length > 0 && <p className="ms-tie">Empate: {st.tied.map((g) => g.map((id) => nameOf.get(id)).join(" e ")).join("; ")} rolam de novo.</p>}
                      {st.order && t.chooser != null && (
                        <label className="ms-choose">
                          {nameOf.get(t.chooser)} venceu a mesa anterior e escolhe onde senta:
                          <select value={t.slot ?? ""} onChange={(e) => setTable(ti, { ...t, slot: e.target.value === "" ? null : Number(e.target.value) })}>
                            <option value="">Escolha</option>
                            {Array.from({ length: st.order.length + 1 }, (_, k) => (
                              <option key={k} value={k}>
                                {k === 0
                                  ? `1º, antes de ${nameOf.get(st.order![0])}`
                                  : k === st.order!.length
                                    ? `Último, depois de ${nameOf.get(st.order![k - 1])}`
                                    : `${k + 1}º, entre ${nameOf.get(st.order![k - 1])} e ${nameOf.get(st.order![k])}`}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {st.seats && (
                        <ol className="ms-seats preview">
                          {st.seats.map((id, k) => (
                            <li key={id}>
                              <span className="ms-pos">{k + 1}º</span>
                              <span className="ms-name">{nameOf.get(id)}</span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  );
                })}
              </div>
              {allDone ? (
                <ActionForm action={publishRound} submitLabel="Publicar a partida e avisar os jogadores">
                  <input type="hidden" name="gameDayId" value={dayId} />
                  <input type="hidden" name="round" value={nextRound} />
                  <input type="hidden" name="payload" value={payload} />
                </ActionForm>
              ) : (
                <p className="muted">Falta {draft.some((t) => tableState(t).order == null) ? "completar os dados" : "o vencedor escolher o lugar"} para publicar.</p>
              )}
            </>
          )}
        </section>
      )}
      {asking && (
        <div className="mz-modal" role="dialog" aria-modal="true" aria-labelledby="ms-ask" onClick={(e) => e.target === e.currentTarget && setAsking(false)}>
          <div className="mz-sheet">
            <h3 id="ms-ask">Começar a {nextRound}ª partida da noite?</h3>
            <p>
              Na {nextRound - 1}ª jogaram {lastPlayers.join(", ")}. Quem venceu a mesa escolhe o lugar e os outros rolam o d30 de novo.
            </p>
            <div className="mz-sheet-actions">
              <button type="button" onClick={() => startBuild(!tournament)}>Sim, com os mesmos jogadores</button>
              <button type="button" className="secondary" onClick={() => startBuild(false)}>Mudar quem joga</button>
              <button type="button" className="secondary" onClick={() => setAsking(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
