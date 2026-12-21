import Link from "next/link";
import { asc, desc, eq, gte, inArray } from "drizzle-orm";
import { addSpareCard, answerCardRequest, createCardRequest, removeSpareCard, deleteCardRequest, setRequestStatus, withdrawOffer } from "@/app/actions/market";
import { ActionForm } from "@/components/ActionForm";
import { Avatar } from "@/components/Avatar";
import { CardArt } from "@/components/CardArt";
import { getDb, schema } from "@/db";
import { rival } from "@/lib/accountStats";
import { requirePlayer } from "@/lib/auth";
import { cryptInfo } from "@/lib/cardInfo";
import { cardArtUrl, cardOfDay } from "@/lib/cardOfDay";
import { WEEKDAYS, shortDate, todayIso, weekday } from "@/lib/dates";
import { MARKET_NAME, playgroupMeta, timeAgo } from "@/lib/market";
import { datedResultRows, official, photoVersions } from "@/lib/queries";

export const metadata = { title: `${MARKET_NAME} · Powerbase NL` };

const TABS = [
  { key: "abertos", label: "Pedidos abertos" },
  { key: "meus", label: "Meus pedidos" },
  { key: "ajudar", label: "Que eu posso ajudar" },
  { key: "combinados", label: "Combinados" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const pct = (n: number) => `${Math.round(n * 100)}%`;
const dayLabel = (d: string) => `${WEEKDAYS[weekday(d)].slice(0, 3)}, ${shortDate(d)}`;

export default async function MarketSquarePage({ searchParams }: { searchParams: Promise<{ aba?: string; pedir?: string }> }) {
  const player = await requirePlayer();
  const sp = await searchParams;
  const tab: Tab = TABS.find((t) => t.key === sp.aba)?.key ?? "abertos";
  const today = todayIso();
  const year = today.slice(0, 4);
  const db = await getDb();

  const [requests, offers, players, upcoming, versions, metaRows, allRows, seats, spare] = await Promise.all([
    db.select().from(schema.cardRequests).orderBy(desc(schema.cardRequests.createdAt)),
    db.select().from(schema.cardOffers).orderBy(asc(schema.cardOffers.createdAt)),
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players),
    db.select().from(schema.gameDays).where(gte(schema.gameDays.date, today)).orderBy(asc(schema.gameDays.date)).limit(4),
    db
      .select({ cards: schema.deckVersions.cards, playerId: schema.decks.playerId })
      .from(schema.deckVersions)
      .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId)),
    db
      .select({ archetype: schema.decks.archetype, tables: schema.results.tables, gw: schema.results.gw, date: schema.gameDays.date })
      .from(schema.results)
      .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.results.gameDayId))
      .innerJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
      .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(official()),
    datedResultRows(),
    db.select().from(schema.tableSeats),
    db.select().from(schema.trades).where(eq(schema.trades.kind, "tenho")).orderBy(asc(schema.trades.cardName)),
  ]);

  const nameOf = new Map(players.map((p) => [p.id, p.name]));
  const firstName = (id: number) => (nameOf.get(id) ?? "?").split(" ")[0];
  const dayById = new Map(upcoming.map((d) => [d.id, d.date]));
  const pastDayIds = offers.map((o) => o.gameDayId).filter((id): id is number => id != null && !dayById.has(id));
  if (pastDayIds.length) {
    const more = await db.select().from(schema.gameDays).where(inArray(schema.gameDays.id, [...new Set(pastDayIds)]));
    for (const d of more) dayById.set(d.id, d.date);
  }

  // Cartas que cada jogador tem nas listas, para achar a arte e o "posso ajudar".
  const cardId = new Map<string, number>();
  const myCards = new Set<string>();
  const groupCards = new Set<string>();
  for (const v of versions) {
    for (const c of v.cards) {
      const key = c.name.toLowerCase();
      cardId.set(key, c.id);
      groupCards.add(c.name);
      if (v.playerId === player.id) myCards.add(key);
    }
  }

  for (const t of spare) if (t.playerId === player.id) myCards.add(t.cardName.toLowerCase());
  const spareOwners = (name: string) => spare.filter((t) => t.cardName.toLowerCase() === name.toLowerCase() && t.playerId !== player.id);
  const mySpare = spare.filter((t) => t.playerId === player.id);
  const othersSpare = new Map<string, typeof spare>();
  for (const t of spare) {
    if (t.playerId === player.id) continue;
    const key = t.cardName.toLowerCase();
    othersSpare.set(key, [...(othersSpare.get(key) ?? []), t]);
  }
  const offersOf = (id: number) => offers.filter((o) => o.requestId === id);
  const open = requests.filter((r) => r.status === "aberto");
  const monthAgo = Date.now() - 30 * 86_400_000;
  const lists: Record<Tab, typeof requests> = {
    abertos: open,
    meus: requests.filter((r) => r.playerId === player.id && (r.status === "aberto" || (r.closedAt?.getTime() ?? 0) > monthAgo)),
    ajudar: open.filter((r) => r.playerId !== player.id && myCards.has(r.cardName.toLowerCase())),
    combinados: requests.filter((r) => r.status === "combinado" && (r.closedAt?.getTime() ?? 0) > monthAgo),
  };
  const shown = lists[tab];

  const artIds = [...new Set(shown.map((r) => cardId.get(r.cardName.toLowerCase())).filter((id): id is number => id != null))];
  const info = await cryptInfo(artIds);
  const artOf = (name: string) => {
    const id = cardId.get(name.toLowerCase());
    return (id != null && info.get(id)?.img) || cardArtUrl(name);
  };

  const meta = playgroupMeta(metaRows.filter((r) => String(r.date).startsWith(year)));
  const next = upcoming[0];
  // A partida mais recente sorteada no próximo dia (no dia do jogo, a que está para começar).
  const daySeats = next ? seats.filter((s) => s.gameDayId === next.id) : [];
  const nextRound = daySeats.length ? Math.max(...daySeats.map((s) => s.round)) : 0;
  const nextSeats = daySeats.filter((s) => s.round === nextRound);
  const tables = [...new Set(nextSeats.map((s) => s.tableNumber))].sort((a, b) => a - b).map((n) => ({
    n,
    seats: nextSeats.filter((s) => s.tableNumber === n).sort((a, b) => a.seat - b.seat),
  }));
  const rv = rival(allRows.filter((r) => r.date.startsWith(year)), player.id, seats);
  const photos = rv ? await photoVersions([player.id, rv.playerId]) : new Map<number, number>();
  const card = cardOfDay(today);

  return (
    <div className="mk">
      <div className="lb-head">
        <div>
          <p className="mk-kicker">{MARKET_NAME} · o ponto de encontro do playgroup</p>
          <h1>{MARKET_NAME}</h1>
          <p className="lb-sub">Peça cartas, veja o meta do grupo e saiba onde vai sentar no próximo jogo.</p>
        </div>
      </div>

      <section className="mk-mural">
        <div className="mk-mural-head">
          <div>
            <p className="mk-kicker">Mural de cartas</p>
            <h2>Quem tem essa carta?</h2>
            <p>Peça a carta que falta no seu deck. Quem tiver responde, diz em que dia leva e se quer algo em troca.</p>
          </div>
          <details className="mk-new" open={sp.pedir === "1"}>
            <summary className="btn">+ Pedir uma carta</summary>
            <ActionForm action={createCardRequest} submitLabel="Publicar pedido" className="mk-form">
              <label>
                Carta
                <input name="cardName" list="group-cards" required maxLength={80} placeholder="ex.: Deflection" autoComplete="off" />
              </label>
              <label>
                Quantas cópias
                <input name="count" type="number" min={1} max={24} defaultValue={1} />
              </label>
              <fieldset className="mk-trade">
                <legend>Oferece algo em troca?</legend>
                <label><input type="radio" name="trade" value="nao" defaultChecked /> Não</label>
                <label><input type="radio" name="trade" value="sim" /> Sim</label>
                <input name="offer" className="mk-trade-text" maxLength={120} placeholder="ex.: Villein ×2, ou a combinar" />
              </fieldset>
            </ActionForm>
            <datalist id="group-cards">
              {[...groupCards].sort().map((c) => <option key={c} value={c} />)}
            </datalist>
          </details>
        </div>

        <nav className="mk-tabs">
          {TABS.map((t) => (
            <Link key={t.key} href={t.key === "abertos" ? "/market-square" : `/market-square?aba=${t.key}`} className={t.key === tab ? "on" : undefined}>
              {t.label}
              {t.key !== "combinados" && lists[t.key].length > 0 && ` · ${lists[t.key].length}`}
            </Link>
          ))}
        </nav>

        {shown.length === 0 ? (
          <p className="mk-empty">
            {tab === "abertos" && "Nenhum pedido aberto. Falta alguma carta no seu deck? Peça no botão acima."}
            {tab === "meus" && "Você ainda não pediu nenhuma carta."}
            {tab === "ajudar" && "Nenhum pedido aberto é de uma carta que está nas suas listas."}
            {tab === "combinados" && "Nenhum pedido combinado nos últimos 30 dias."}
          </p>
        ) : (
          <div className="mk-reqs">
            {shown.map((r) => {
              const os = offersOf(r.id);
              const got = Math.min(r.count, os.reduce((s, o) => s + o.count, 0));
              const mine = r.playerId === player.id;
              const myOffer = os.find((o) => o.playerId === player.id);
              const done = r.status === "combinado";
              return (
                <article key={r.id} className={`mk-req ${done ? "done" : ""}`}>
                  <div className="mk-req-top">
                    <CardArt name={r.cardName} src={artOf(r.cardName)} className="mk-art" />
                    <div>
                      <span className="mk-qty">×{r.count}</span>
                      <b className="mk-card">{r.cardName}</b>
                      <span className="mk-who">
                        {mine ? "Você" : nameOf.get(r.playerId)} · {timeAgo(r.createdAt)}
                      </span>
                    </div>
                  </div>
                  <p className={`mk-offer ${r.offer ? "" : "no"}`}>
                    {r.offer ? <>Oferece em troca: <b>{r.offer}</b></> : "Não oferece troca"}
                  </p>
                  <div className="mk-need">
                    <span>{got} de {r.count}{got >= r.count ? " ✓" : ""}</span>
                    <div className="bar gold"><i style={{ width: pct(got / r.count) }} /></div>
                  </div>
                  {!mine && !done && spareOwners(r.cardName).length > 0 && (
                    <p className="mk-spare-hint">Na vitrine de {spareOwners(r.cardName).map((t) => firstName(t.playerId)).join(", ")}</p>
                  )}
                  <ul className="mk-resp">
                    {os.length === 0 && <li className="faint">Ninguém respondeu ainda</li>}
                    {os.map((o) => {
                      const d = o.gameDayId ? dayById.get(o.gameDayId) : undefined;
                      return (
                        <li key={o.id}>
                          <span>
                            {o.playerId === player.id ? "Você" : firstName(o.playerId)} leva <b>{o.count}</b> · {d ? dayLabel(d) : "data a combinar"}
                          </span>
                          <span className="ok">{o.wants ? `quer ${o.wants}` : "sem troca"}</span>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="mk-act">
                    {done ? (
                      mine ? (
                        <form action={setRequestStatus}>
                          <input type="hidden" name="requestId" value={r.id} />
                          <input type="hidden" name="status" value="aberto" />
                          <button type="submit" className="secondary">Combinado ✓ · reabrir</button>
                        </form>
                      ) : (
                        <span className="mk-done">Combinado ✓</span>
                      )
                    ) : mine ? (
                      <>
                        <form action={setRequestStatus}>
                          <input type="hidden" name="requestId" value={r.id} />
                          <input type="hidden" name="status" value="combinado" />
                          <button type="submit">Marcar como combinado</button>
                        </form>
                        <form action={deleteCardRequest}>
                          <input type="hidden" name="requestId" value={r.id} />
                          <button type="submit" className="secondary">Apagar</button>
                        </form>
                      </>
                    ) : (
                      <>
                        <details className="mk-have">
                          <summary className="btn">{myOffer ? "Mudar minha resposta" : "Eu tenho"}</summary>
                          <ActionForm action={answerCardRequest} submitLabel="Enviar resposta" className="mk-form">
                            <input type="hidden" name="requestId" value={r.id} />
                            <label>
                              Quantas você leva
                              <input name="count" type="number" min={1} max={r.count} defaultValue={myOffer?.count ?? Math.max(1, r.count - got)} />
                            </label>
                            <label>
                              Em que dia
                              <select name="gameDayId" defaultValue={myOffer?.gameDayId ?? upcoming[0]?.id ?? ""}>
                                {upcoming.map((d) => (
                                  <option key={d.id} value={d.id}>{dayLabel(d.date)}</option>
                                ))}
                                <option value="">A combinar</option>
                              </select>
                            </label>
                            <fieldset className="mk-trade">
                              <legend>Quer algo em troca?</legend>
                              <label><input type="radio" name="trade" value="nao" defaultChecked={!myOffer?.wants} /> Não</label>
                              <label><input type="radio" name="trade" value="sim" defaultChecked={Boolean(myOffer?.wants)} /> Sim</label>
                              <input name="wants" className="mk-trade-text" maxLength={120} defaultValue={myOffer?.wants} placeholder={r.offer ? `ex.: ${r.offer}` : "ex.: Blood Doll ×1"} />
                            </fieldset>
                          </ActionForm>
                        </details>
                        {myOffer && (
                          <form action={withdrawOffer}>
                            <input type="hidden" name="requestId" value={r.id} />
                            <button type="submit" className="secondary">Retirar</button>
                          </form>
                        )}
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>


      <section className="panel mk-vitrine">
        <div className="mk-vit-head">
          <div>
            <p className="mk-kicker">Vitrine</p>
            <h2>Tenho para trocar</h2>
            <p className="dim">Liste as cartas que você tem sobrando. Quando alguém pedir uma delas no mural, você recebe um aviso na hora.</p>
          </div>
        </div>
        <div className="mk-vit-grid">
          <div>
            <h3>Minha vitrine</h3>
            <ActionForm action={addSpareCard} submitLabel="Colocar na vitrine" className="mk-vit-form">
              <input name="cardName" list="group-cards" required maxLength={80} placeholder="Nome da carta" autoComplete="off" aria-label="Carta" />
              <input name="count" type="number" min={1} max={24} defaultValue={1} aria-label="Quantidade" />
            </ActionForm>
            {mySpare.length === 0 ? (
              <p className="faint">Sua vitrine está vazia.</p>
            ) : (
              <ul className="mk-vit-list">
                {mySpare.map((t) => (
                  <li key={t.id}>
                    <span><b>×{t.count}</b> {t.cardName}</span>
                    <form action={removeSpareCard}>
                      <input type="hidden" name="id" value={t.id} />
                      <button type="submit" className="mk-x" aria-label={`Tirar ${t.cardName}`}>✕</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3>Vitrine do grupo <small>{othersSpare.size} {othersSpare.size === 1 ? "carta" : "cartas"}</small></h3>
            {othersSpare.size === 0 ? (
              <p className="faint">Ninguém colocou cartas na vitrine ainda.</p>
            ) : (
              <ul className="mk-vit-list all">
                {[...othersSpare.values()].map((ts) => (
                  <li key={ts[0].cardName}>
                    <span>{ts[0].cardName}</span>
                    <small>{ts.map((t) => `${firstName(t.playerId)} ×${t.count}`).join(" · ")}</small>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <div className="mk-g3">
        <section className="panel">
          <h3>Meta do playgroup <small>temporada {year}</small></h3>
          {meta.length === 0 ? (
            <p className="faint">O meta aparece quando os decks jogados tiverem arquétipo. Marque o dos seus em <Link href="/meus-decks">Meus decks</Link>.</p>
          ) : (
            <>
              <ul className="mk-meta">
                {meta.map((m) => (
                  <li key={m.archetype}>
                    <b>{m.archetype}</b>
                    <div className="bar"><i style={{ width: pct(m.share) }} /></div>
                    <span className="dim">{pct(m.share)}</span>
                    <span>{pct(m.winRate)} vit.</span>
                  </li>
                ))}
              </ul>
              <p className="faint mk-foot">% das mesas jogadas e taxa de vitória (GW por mesa) de cada arquétipo.</p>
            </>
          )}
        </section>

        <section className="panel">
          <h3>Mesas do próximo jogo {next && <small>{dayLabel(next.date)}{nextRound > 1 ? ` · ${nextRound}ª partida` : ""}</small>}</h3>
          {!next ? (
            <p className="faint">Ainda não há próximo dia de jogo marcado. Veja o <Link href="/calendario">calendário</Link>.</p>
          ) : tables.length === 0 ? (
            <p className="faint">As mesas aparecem aqui quando o organizador fizer o sorteio.</p>
          ) : (
            <>
            <div className="mk-seats">
              {tables.map((t) => (
                <Link key={t.n} href={`/mesa/${next.id}/${nextRound}/${t.n}`}>
                  <b>Mesa {t.n}</b>
                  {t.seats.map((s) => (
                    <span key={s.id} className={s.playerId === player.id ? "me" : undefined}>
                      {s.playerId === player.id ? `${firstName(s.playerId)} (você)` : firstName(s.playerId)}
                    </span>
                  ))}
                </Link>
              ))}
            </div>
            <p className="faint mk-foot"><Link href={`/mesa/${next.id}`}>Acompanhar a parcial do dia →</Link></p>
            </>
          )}
        </section>

        <section className="panel">
          <h3>Seu rival</h3>
          {!rv ? (
            <p className="faint">Seu rival aparece depois do seu primeiro dia de jogo na temporada.</p>
          ) : (
            <>
              <div className="mk-rv">
                <div>
                  <Avatar playerId={player.id} name={player.name} version={photos.get(player.id)} size={52} />
                  <span>Você</span>
                  <small>{rv.myPosition}º · {rv.myGw} GW</small>
                </div>
                <span className="mk-vs">VS</span>
                <Link href={`/jogadores/${rv.playerId}`}>
                  <Avatar playerId={rv.playerId} name={rv.playerName} version={photos.get(rv.playerId)} size={52} />
                  <span>{rv.playerName.split(" ")[0]}</span>
                  <small>{rv.position}º · {rv.gw} GW</small>
                </Link>
              </div>
              <p className="faint mk-foot center">
                {rv.together > 0
                  ? `Mesma mesa ${rv.together} ${rv.together === 1 ? "vez" : "vezes"}${rv.scored ? `. Você fez mais VP em ${rv.ahead}.` : "."}`
                  : rv.myGw === rv.gw
                    ? "Empatados em GW. O próximo dia de jogo decide."
                    : `${Math.abs(rv.myGw - rv.gw)} GW separam vocês.`}
              </p>
            </>
          )}
        </section>
      </div>

      <section className="mk-cotd">
        <CardArt name={card.name} src={cardArtUrl(card.name)} className="mk-bigart" />
        <div>
          <p className="mk-kicker">Carta do dia · muda todo dia</p>
          <h2>{card.name}</h2>
          <p className="mk-kind">{card.kind}</p>
          <div className="mk-rule">
            <b>A regra que confunde:</b> {card.rule}
          </div>
          <Link href="/aprender" className="mk-learn">Mais regras em Aprender →</Link>
        </div>
      </section>
    </div>
  );
}
