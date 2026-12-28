import Link from "next/link";
import { duplicateDeck, importNewDeck, refreshDeck, renameDeck, saveDeckNotes, setDeckArchetype, toggleDeckPrivacy, toggleLendable, toggleMainDeck } from "@/app/actions/decks";
import { ActionForm } from "@/components/ActionForm";
import { VtesIcon } from "@/components/VtesIcon";
import { discIcon } from "@/lib/vtesIcons";
import { DeckSheet } from "@/components/DeckSheet";
import { requirePlayer } from "@/lib/auth";
import { cryptInfo } from "@/lib/cardInfo";
import { HandTester } from "./HandTester";
import { playerDecks, playerHistory } from "@/lib/queries";
import { ARCHETYPES, deckDiff, deckLegality, deckNumbers, deckPerf, deckText, lackeyText, type DeckPlay } from "@/lib/deckStats";
import { DeleteDeck } from "./DeleteDeck";
import { RatingSpark } from "@/components/RatingSpark";
import { loadDeckRatings } from "@/lib/deckStrengthData";
import { ExportDeck } from "./ExportDeck";

const SOURCE: Record<string, string> = { vdb: "VDB", amaranth: "Amaranth", vtesdecks: "VTES Decks", texto: "lista em texto" };
const dateBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const dayBr = (iso: string) => iso.split("-").reverse().join("/");
const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const pct = (n: number) => `${Math.round(n * 100)}%`;

const ORDERS = [
  { key: "nome", label: "Nome" },
  { key: "recente", label: "Recentes" },
  { key: "jogado", label: "Mesas" },
  { key: "gw", label: "GW" },
] as const;

export default async function MeusDecksPage({ searchParams }: { searchParams: Promise<{ deck?: string; erro?: string; ok?: string; ordem?: string; aba?: string }> }) {
  const player = await requirePlayer();
  const sp = await searchParams;
  const [decks, history, ratings] = await Promise.all([playerDecks(player.id), playerHistory(player.id), loadDeckRatings()]);

  const usage = (versionIds: number[]) => {
    const rows = history.filter((h) => h.deckVersionId && versionIds.includes(h.deckVersionId));
    return { days: rows.length, tables: rows.reduce((n, r) => n + r.tables, 0), gw: rows.reduce((n, r) => n + r.gw, 0) };
  };
  const tab = sp.aba === "testar" ? "testar" : "deck";
  const order = ORDERS.find((o) => o.key === sp.ordem)?.key ?? "nome";
  const lastPlayed = (versionIds: number[]) => history.find((h) => h.deckVersionId && versionIds.includes(h.deckVersionId))?.date ?? "";
  const sortedDecks = decks
    .map((d) => {
      const ids = d.versions.map((v) => v.id);
      const recent = [String(lastPlayed(ids)), d.versions[0].importedAt.toISOString()].sort().pop()!;
      return { ...d, u: usage(ids), recent };
    })
    .sort((a, b) =>
      order === "jogado" ? b.u.tables - a.u.tables || b.u.gw - a.u.gw
      : order === "gw" ? b.u.gw - a.u.gw || b.u.tables - a.u.tables
      : order === "recente" ? b.recent.localeCompare(a.recent)
      : 0,
    )
    .sort((a, b) => (order === "nome" ? Number(b.deck.isMain) - Number(a.deck.isMain) : 0));
  const selected = decks.find((d) => String(d.deck.id) === sp.deck) ?? sortedDecks[0];
  const latest = selected?.versions[0];
  const info = latest ? await cryptInfo(latest.cards.map((c) => c.id)) : new Map();
  const selUsage = selected ? usage(selected.versions.map((v) => v.id)) : null;
  const plays = (versionIds: number[]): DeckPlay[] =>
    history.filter((h) => h.deckVersionId && versionIds.includes(h.deckVersionId)).map((h) => ({ ...h, date: String(h.date) }));
  const perf = selected ? deckPerf(plays(selected.versions.map((v) => v.id))) : null;
  const issues = latest ? deckLegality(latest.cards, info) : [];
  const numbers = latest ? deckNumbers(latest.cards, info) : null;
  const deckDays = selected ? plays(selected.versions.map((v) => v.id)) : [];
  const versionOf = (id: number | null) => selected?.versions.find((v) => v.id === id)?.version;
  const q = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ordem: order === "nome" ? undefined : order, ...extra })) if (v) params.set(k, v);
    return `/meus-decks?${params}`;
  };

  return (
    <div className="md">
      <div className="lb-head">
        <div>
          <h1>Meus decks</h1>
          <p className="lb-sub">Importe pelo link do VDB, Amaranth ou VTES Decks. O site confere sozinho a cada 6 horas: quando o deck muda na origem, uma versão nova é guardada e você recebe um aviso. O botão "Atualizar da origem" confere na hora. Para ver como cada deck está indo nas mesas, abra <Link href="/minhas-estatisticas">Minhas estatísticas</Link>.</p>
        </div>
      </div>

      {sp.ok === "apagado" && <p className="ok">Deck apagado.</p>}
      {sp.ok === "duplicado" && <p className="ok">Cópia criada. Ela começa na versão 1 e pode ser renomeada.</p>}

      <section className="panel md-import" id="subir">
        <h2>Subir um deck</h2>
        <ActionForm action={importNewDeck} submitLabel="Subir deck" className="md-import-form">
          <label className="grow">
            Link ou lista em texto (TWD, Lackey, JOL)
            <textarea name="input" required rows={2} placeholder="https://vdb.im/decks/..." />
          </label>
          <label>
            Nome do deck (opcional)
            <input name="name" placeholder="usa o nome da origem" />
          </label>
        </ActionForm>
      </section>

      {decks.length === 0 ? (
        <div className="lb-empty">Você ainda não subiu nenhum deck.</div>
      ) : (
        <div className="md-grid">
          <div className="md-side">
            <div className="md-order">
              {ORDERS.map((o) => (
                <Link key={o.key} href={q({ ordem: o.key, deck: selected ? String(selected.deck.id) : undefined, aba: tab === "testar" ? "testar" : undefined })} className={o.key === order ? "on" : ""}>
                  {o.label}
                </Link>
              ))}
            </div>
            <nav className="md-list">
              {sortedDecks.map(({ deck, versions, u }) => (
                <Link key={deck.id} href={q({ deck: String(deck.id), aba: tab === "testar" ? "testar" : undefined })} className={deck.id === selected?.deck.id ? "on" : ""}>
                  <strong>
                    {deck.isMain && <span className="md-star" title="Deck principal">★</span>}
                    {deck.name}
                    {deck.isPrivate && <i className="lock" title="Lista privada" />}
                  </strong>
                  <small>
                    {deck.archetype ? `${deck.archetype} · ` : ""}v{versions[0].version} ·{" "}
                    {u.days ? `${u.days} ${u.days === 1 ? "dia" : "dias"} · ${u.gw} GW` : "ainda não jogado"}
                  </small>
                </Link>
              ))}
            </nav>
          </div>

          {selected && latest && selUsage && (
            <section className="panel pf-deck">
              <div className="pf-deck-head">
                <div>
                  <h2>
                    {selected.deck.isMain && <span className="md-star" title="Deck principal">★</span>}
                    {selected.deck.name}
                    {selected.deck.archetype && <span className="chip md-arch">{selected.deck.archetype}</span>}
                  </h2>
                  <p>
                    Versão {latest.version} · importada {selected.deck.source !== "texto" ? `do ${SOURCE[selected.deck.source]} ` : "de lista em texto "}em {dateBr(latest.importedAt)}
                    {selUsage.days > 0 && ` · ${selUsage.days} ${selUsage.days === 1 ? "dia" : "dias"}, ${selUsage.tables} mesas, ${selUsage.gw} GW`}
                  </p>
                </div>
                <div className="pf-deck-tools">
                  <span className="chip">Cripta {latest.cryptCount}</span>
                  <span className="chip">Biblioteca {latest.libraryCount}</span>
                  {selected.deck.sourceUrl && (
                    <a className="btn-ghost" href={selected.deck.sourceUrl} target="_blank" rel="noreferrer">
                      Abrir no {SOURCE[selected.deck.source]} ↗
                    </a>
                  )}
                </div>
              </div>

              <div className="md-actions">
                {selected.deck.sourceUrl && (
                  <ActionForm action={refreshDeck} submitLabel="Atualizar da origem" className="md-refresh">
                    <input type="hidden" name="deckId" value={selected.deck.id} />
                  </ActionForm>
                )}
                <form action={toggleDeckPrivacy}>
                  <input type="hidden" name="deckId" value={selected.deck.id} />
                  <button type="submit" className="secondary">{selected.deck.isPrivate ? "Tornar lista pública" : "Tornar lista privada"}</button>
                </form>
                <form action={toggleMainDeck}>
                  <input type="hidden" name="deckId" value={selected.deck.id} />
                  <button type="submit" className="secondary">{selected.deck.isMain ? "★ Deck principal" : "☆ Marcar como principal"}</button>
                </form>
                <ExportDeck deckId={selected.deck.id} name={selected.deck.name} text={deckText(selected.deck.name, latest.cards, info)} lackey={lackeyText(latest.cards)} />
                <form action={toggleLendable}>
                  <input type="hidden" name="deckId" value={selected.deck.id} />
                  <button type="submit" className="secondary" title="Aparece em Decks de empréstimo para um novato pedir">{selected.deck.lendable ? "✓ Emprestando para novatos" : "Emprestar para novatos"}</button>
                </form>
                <form action={duplicateDeck}>
                  <input type="hidden" name="deckId" value={selected.deck.id} />
                  <button type="submit" className="md-dup" title="Cria um deck novo com as mesmas cartas">⧉ Duplicar</button>
                </form>
                <details className="md-rename">
                  <summary>Renomear</summary>
                  <form action={renameDeck}>
                    <input type="hidden" name="deckId" value={selected.deck.id} />
                    <input name="name" aria-label="Nome do deck" defaultValue={selected.deck.name} required maxLength={80} />
                    <button type="submit">Salvar</button>
                  </form>
                </details>
                {selUsage.days === 0 ? (
                  <DeleteDeck deckId={selected.deck.id} name={selected.deck.name} />
                ) : (
                  <span className="faint md-note">Deck já jogado não pode ser apagado</span>
                )}
              </div>
              {sp.erro === "usado" && <p className="error">Esse deck já foi usado num dia de jogo e não pode ser apagado.</p>}
              <p className={`md-privacy ${selected.deck.isPrivate ? "priv" : ""}`}>
                {selected.deck.isPrivate
                  ? "Lista privada: no seu perfil aparece só o nome do deck. As cartas ficam visíveis só para você e o organizador."
                  : "Lista pública: qualquer pessoa vê as cartas no seu perfil."}
                {selected.deck.isMain && " Este é o seu deck principal: ele aparece primeiro no seu perfil."}
              </p>

              <nav className="md-tabs">
                <Link href={q({ deck: String(selected.deck.id) })} className={tab === "testar" ? undefined : "on"}>Deck</Link>
                <Link href={q({ deck: String(selected.deck.id), aba: "testar" })} className={tab === "testar" ? "on" : undefined}>Simular partida</Link>
              </nav>

              {tab === "testar" ? (
                <HandTester
                  deckId={selected.deck.id}
                  crypt={latest.cards.filter((c) => c.kind === "Crypt").map((c) => {
                    const i = info.get(c.id);
                    return { id: c.id, name: c.name, count: c.count, capacity: i?.capacity ?? null, disciplines: i?.disciplines ?? [], img: i?.img ?? "", clan: i?.clan ?? "", text: i?.text ?? "", adv: i?.advanced ?? false, group: i?.group ?? "" };
                  })}
                  library={latest.cards.filter((c) => c.kind === "Library").map((c) => {
                    const i = info.get(c.id);
                    return { id: c.id, name: c.name, count: c.count, types: c.types, img: i?.img ?? "", poolCost: Number(i?.poolCost) || 0, clan: i?.clan ?? "", text: i?.text ?? "" };
                  })}
                />
              ) : (
              <>
              <div className="md-about">
                <form action={setDeckArchetype} className="md-arch-form">
                  <input type="hidden" name="deckId" value={selected.deck.id} />
                  <label>
                    Arquétipo
                    <input name="archetype" list="archetypes" defaultValue={selected.deck.archetype ?? ""} placeholder="ex.: Stealth Bleed" maxLength={40} />
                  </label>
                  <datalist id="archetypes">
                    {ARCHETYPES.map((a) => <option key={a} value={a} />)}
                  </datalist>
                  <button type="submit" className="secondary">Salvar</button>
                </form>
                <details className="md-notes" open={Boolean(selected.deck.notes) || sp.ok === "notas"}>
                  <summary>Notas {selected.deck.notes ? "" : "(só você vê)"}</summary>
                  <form action={saveDeckNotes}>
                    <input type="hidden" name="deckId" value={selected.deck.id} />
                    <textarea name="notes" rows={3} defaultValue={selected.deck.notes} placeholder="Ideias de troca, contra quem foi mal, o que testar..." maxLength={4000} />
                    <div className="md-notes-foot">
                      <small className="faint">Só você vê estas notas.</small>
                      {sp.ok === "notas" && <small className="ok-inline">Notas salvas.</small>}
                      <button type="submit" className="secondary">Salvar notas</button>
                    </div>
                  </form>
                </details>
              </div>

              {(() => {
                const r = ratings.get(selected.deck.id);
                return (
                  <div className="md-strength">
                    <div>
                      <span className="label">Força do deck</span>
                      <strong>{r ? Math.round(r.rating) : 1500}</strong>
                      <small>
                        {r
                          ? `depois de ${r.tables} ${r.tables === 1 ? "mesa" : "mesas"}. Começa em 1500 e sobe quando o deck termina à frente de decks fortes.`
                          : "Começa em 1500 e muda a cada mesa validada da tela Jogar em que você informar este deck."}
                      </small>
                    </div>
                    {r && r.history.length > 0 && <RatingSpark points={r.history} />}
                    {decks.length > 1 && (
                      <Link className="btn-ghost" href={`/meus-decks/duelo?a=${selected.deck.id}`}>Duelo de decks</Link>
                    )}
                  </div>
                );
              })()}

              {perf && perf.days > 0 ? (
                <div className="md-perf">
                  <div className="stat">
                    <span className="label">Jogado</span>
                    <strong>{perf.days}<small> {perf.days === 1 ? "dia" : "dias"} · {perf.tables} mesas</small></strong>
                  </div>
                  <div className="stat">
                    <span className="label">GW · VP</span>
                    <strong>{perf.gw}<small> GW · {num(perf.vp)} VP</small></strong>
                  </div>
                  <div className="stat">
                    <span className="label">Média por mesa</span>
                    <strong>{num(perf.avgVp)}<small> VP</small></strong>
                    <em>vitória em {pct(perf.winRate)} das mesas</em>
                  </div>
                  <div className="stat">
                    <span className="label">Melhor dia</span>
                    {perf.best && (
                      <>
                        <strong>{perf.best.gw}<small> GW · {num(perf.best.vp)} VP</small></strong>
                        <em>{dayBr(perf.best.date)}</em>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <p className="md-unplayed">Este deck ainda não foi jogado. O desempenho aparece aqui depois do primeiro dia de jogo.</p>
              )}

              {issues.length === 0 ? (
                <p className="md-legal ok-legal">✓ Lista legal: cripta, biblioteca, grupos e cartas banidas conferidos.</p>
              ) : (
                <ul className="md-legal">
                  {issues.map((i) => (
                    <li key={i.text} className={i.level}>
                      <strong>{i.level === "erro" ? "Lista ilegal" : "Atenção"}</strong> {i.text}
                    </li>
                  ))}
                </ul>
              )}

              {numbers && (numbers.avgCapacity != null || numbers.openWith.length > 0) && (
                <div className="md-numbers">
                  <div>
                    <p className="lib-title">Cripta</p>
                    {numbers.avgCapacity != null && (
                      <p className="md-num-line">Capacidade média <strong>{num(numbers.avgCapacity)}</strong></p>
                    )}
                    {numbers.openWith.length > 0 && (
                      <>
                        <p className="md-num-cap">Chance de abrir com ao menos um vampiro com:</p>
                        <ul className="md-bars">
                          {numbers.openWith.map((o) => (
                            <li key={o.discipline} title={`${o.copies} de ${latest.cryptCount} cartas da cripta`}>
                              <span className="d">
                                <VtesIcon src={discIcon(o.discipline.toLowerCase()).src} back="circle" />
                                {o.discipline}
                              </span>
                              <span className="bar"><i style={{ width: pct(o.chance) }} /></span>
                              <span className="v">{pct(o.chance)}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                  <div>
                    <p className="lib-title">Biblioteca</p>
                    <p className="md-num-line">Custo total em pool <strong>{numbers.poolCost}</strong></p>
                    <p className="md-num-line">Custo total em blood <strong>{numbers.bloodCost}</strong></p>
                    <p className="md-num-line">
                      Masters <strong>{numbers.masters}</strong>
                      <span className="faint"> · {numbers.libraryCount ? pct(numbers.masters / numbers.libraryCount) : "0%"} da biblioteca</span>
                    </p>
                  </div>
                </div>
              )}

              <DeckSheet cards={latest.cards} info={info} />

              {deckDays.length > 0 && (
                <div className="md-days">
                  <p className="lib-title">Dias com este deck</p>
                  <table>
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Versão</th>
                        <th className="c">Mesas</th>
                        <th className="c">GW</th>
                        <th className="c">VP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deckDays.map((d) => (
                        <tr key={d.date}>
                          <td>{dayBr(d.date)}</td>
                          <td className="dim">v{versionOf(d.deckVersionId)}</td>
                          <td className="c">{d.tables}</td>
                          <td className="c">{d.gw}</td>
                          <td className="c">{num(d.vp)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {selected.versions.length > 1 && (
                <div className="md-versions">
                  <p className="lib-title">Linhagem do deck</p>
                  {(() => {
                    const played = selected.versions.map((v) => ({ v, p: deckPerf(plays([v.id])) })).filter((x) => x.p.tables >= 2);
                    const best = played.sort((a, b) => b.p.winRate - a.p.winRate || b.p.avgVp - a.p.avgVp)[0];
                    return best && played.length > 1 ? (
                      <p className="md-lineage">
                        A v{best.v.version} é a que mais venceu: {pct(best.p.winRate)} de vitória em {best.p.tables} mesas.
                      </p>
                    ) : null;
                  })()}
                  <ol>
                    {selected.versions.map((v, i) => {
                      const p = deckPerf(plays([v.id]));
                      const prev = selected.versions[i + 1];
                      const changes = prev ? deckDiff(prev.cards, v.cards) : [];
                      return (
                        <li key={v.id}>
                          <div className="md-v-head">
                            <strong>v{v.version}</strong>
                            {i === 0 && <span className="chip">atual</span>}
                            <span className="dim">
                              {dateBr(v.importedAt)} · cripta {v.cryptCount} · biblioteca {v.libraryCount}
                            </span>
                            <span className="md-v-perf">
                              {p.days > 0
                                ? `${p.days} ${p.days === 1 ? "dia" : "dias"} · ${p.tables} mesas · ${p.gw} GW · ${num(p.avgVp)} VP/mesa · vitória ${pct(p.winRate)}`
                                : "não jogada"}
                            </span>
                          </div>
                          {prev ? (
                            changes.length > 0 ? (
                              <ul className="md-diff">
                                {changes.map((c) => (
                                  <li key={c.kind + c.name} className={c.delta > 0 ? "add" : "rem"}>
                                    {c.delta > 0 ? "+" : "−"}
                                    {Math.abs(c.delta)} {c.name}
                                    {c.kind === "Crypt" && <small> cripta</small>}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="md-diff-none">Mesmas cartas da v{prev.version}.</p>
                            )
                          ) : (
                            <p className="md-diff-none">Versão inicial.</p>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
              </>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
