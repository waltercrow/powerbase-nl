import Link from "next/link";
import { ORGANIZER_CONTACT } from "@/lib/contact";
import { archonConfig } from "@/lib/env";
import { ClanMark } from "@/components/ClanMark";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import { logoutEverywhere, markNotificationsRead, messageOrganizer, reportBug, changeOwnCode, requestDeletion, updatePreferences } from "@/app/actions/account";
import { setDisplay } from "@/app/actions/display";
import { toggleAvailability } from "@/app/actions/calendar";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { monthSummary, nearAchievements, rival } from "@/lib/accountStats";
import { hasPasskey } from "@/lib/access";
import { requirePlayer } from "@/lib/auth";
import { awardCatalog } from "@/lib/awardCatalog";
import { todayIso } from "@/lib/dates";
import { initials } from "@/lib/initials";
import { achievements } from "@/lib/profile";
import { datedResultRows, missingDeckCount, photoVersions, playerAwardRows, playerDecks } from "@/lib/queries";
import { InstallApp } from "./InstallApp";
import { PushToggle } from "./PushToggle";
import { pushPublicKey } from "@/lib/push";
import { PhotoUpload } from "./PhotoUpload";
import { cookies, headers } from "next/headers";
import { signToken } from "@/lib/session";
import { ProfileEditor } from "./ProfileEditor";
import { EditModeProvider } from "./EditMode";

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const WEEK = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const ago = (d: Date) => {
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 60) return `há ${Math.max(1, min)} min`;
  if (min < 60 * 24) return `há ${Math.round(min / 60)} h`;
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" });
};
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

function Delta({ now, before }: { now: number; before: number }) {
  const d = now - before;
  if (d === 0) return <em className="eq">igual</em>;
  return <em className={d > 0 ? "up" : "down"}>{d > 0 ? "▲" : "▼"} {num(Math.abs(d))}</em>;
}

const VEKN_MSG: Record<string, string> = {
  ok: "Conta VEKN vinculada. Da próxima vez, você pode entrar direto com o VEKN ID.",
  cancelado: "Você cancelou no Archon. Pode tentar de novo quando quiser.",
  "sem-id": `Sua conta do Archon ainda não tem VEKN ID. Se precisar de ajuda, procure ${ORGANIZER_CONTACT}.`,
  diferente: `O VEKN ID da sua conta do Archon é diferente do que está no seu cadastro. Procure ${ORGANIZER_CONTACT} para corrigir.`,
  "em-uso": `Esse VEKN ID já está em outro cadastro do playgroup. Procure ${ORGANIZER_CONTACT} para resolver.`,
  falhou: `Não deu para vincular agora. Tente de novo; se continuar dando erro, procure ${ORGANIZER_CONTACT}.`,
};

export default async function MinhaContaPage({ searchParams }: { searchParams: Promise<{ ok?: string; vekn?: string; exclusao?: string }> }) {
  const player = await requirePlayer();
  const sp = await searchParams;
  const archon = archonConfig() != null;
  const today = todayIso();
  const year = today.slice(0, 4);
  const db = await getDb();
  const [photos, missing, decks, allRows, awardRows, catalog, upcoming, marked, notes, seats, versions] = await Promise.all([
    photoVersions([player.id]),
    missingDeckCount(player.id),
    playerDecks(player.id),
    datedResultRows(),
    playerAwardRows(player.id),
    awardCatalog(),
    db.select().from(schema.gameDays).where(gte(schema.gameDays.date, today)).orderBy(asc(schema.gameDays.date)).limit(8),
    db.select({ date: schema.availability.date }).from(schema.availability).where(and(eq(schema.availability.playerId, player.id), gte(schema.availability.date, today))),
    db.select().from(schema.notifications).where(eq(schema.notifications.playerId, player.id)).orderBy(desc(schema.notifications.createdAt)).limit(6),
    db.select().from(schema.tableSeats),
    db.select({ cards: schema.deckVersions.cards }).from(schema.deckVersions),
  ]);
  const protectedAccount = await hasPasskey(player.id);
  const version = photos.get(player.id);
  const [theme, textSize] = ((await cookies()).get("pb_display")?.value ?? "escuro.normal").split(".");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const calToken = await signToken({ cal: player.id }, 60 * 60 * 24 * 365 * 5);
  const myFeed = `webcal://${host}/calendario/meu.ics?t=${calToken}`;
  const myGoogle = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(myFeed)}`;
  const mine = allRows.filter((r) => r.playerId === player.id);
  const since = mine.length ? mine.map((r) => r.date).sort()[0].slice(0, 4) : String(player.createdAt.getFullYear());
  const unread = notes.filter((n) => !n.readAt).length;

  // Conquistas que o jogador pode pôr em destaque: as do organizador e as automáticas já ganhas.
  const earned = [
    ...achievements(allRows, player.id).filter((a) => a.earnedOn).map((a) => ({ key: `auto:${a.key}`, name: a.name })),
    ...awardRows.filter((a) => catalog.get(a.award)?.kind === "conquista").map((a) => ({ key: a.award, name: catalog.get(a.award)!.name })),
  ].filter((a, i, list) => list.findIndex((b) => b.key === a.key) === i);
  const crest = (player.featuredAward ?? "").split(",").map((k) => earned.find((a) => a.key === k)).filter((a) => a != null);
  const cardNames = [...new Set(versions.flatMap((v) => v.cards.map((c) => c.name)))].sort((a, b) => a.localeCompare(b));

  const steps = [
    { done: Boolean(version), text: "Colocar uma foto", href: "#foto" },
    { done: Boolean(player.veknId), text: "Informar o VEKN ID", href: "#vekn" },
    { done: decks.length > 0, text: "Importar o primeiro deck", href: "/meus-decks" },
    { done: marked.length > 0, text: "Marcar um dia em que pode jogar", href: "#agenda" },
    { done: Boolean(player.bio || player.favoriteClan), text: "Escrever sua frase ou escolher um clã", href: "#perfil" },
  ];
  const stepsDone = steps.filter((s) => s.done).length;

  const near = nearAchievements(allRows, player.id).slice(0, 2);
  const yearDays = mine.filter((r) => r.date.startsWith(year)).length;
  const summary = monthSummary(allRows, player.id, today);
  const rv = rival(allRows.filter((r) => r.date.startsWith(year)), player.id, seats);

  // Agenda: os próximos sábados e os dias de jogo já marcados, até 4.
  const closed = new Map(upcoming.map((d) => [d.date, d]));
  const markedSet = new Set(marked.map((m) => m.date));
  const allMarks = await db.select({ date: schema.availability.date }).from(schema.availability).where(gte(schema.availability.date, today));
  const countOn = (d: string) => allMarks.filter((m) => m.date === d).length;
  const dates = new Set(upcoming.map((d) => d.date));
  // Próximos fins de semana (sábado e domingo), mais os dias de jogo já marcados.
  for (let i = 0, d = today; dates.size < 12 && i < 60; i++, d = addDays(d, 1)) if ([0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay())) dates.add(d);
  const agenda = [...dates].sort().slice(0, 8);

  return (
    <div className="mc">
      <div className="lb-head">
        <div>
          <h1>Minha conta</h1>
          <p className="lb-sub">Seu perfil, sua agenda e suas preferências num lugar só.</p>
        </div>
      </div>

      <div className="mc-layout">
        <EditModeProvider>
        <aside className="panel mc-card" id="perfil">
          {player.coverCardImg && <div className="mc-cover" style={{ backgroundImage: `url(${player.coverCardImg})` }} />}
          <div id="foto">
            <PhotoUpload
              current={version ? `/api/fotos/${player.id}?v=${version}` : null}
              initials={initials(player.name)}
              badge={player.favoriteClan ? <ClanMark clan={player.favoriteClan} size={40} /> : undefined}
            />
          </div>
          <h2>
            {player.name}
          </h2>
          {player.bio && <p className="mc-bio">“{player.bio}”</p>}
          <p className="mc-tags">
            {player.isOrganizer && <span className="chip gold">Organizador</span>}
            {player.favoriteClan && <span className="chip">Clã favorito · {player.favoriteClan}</span>}
          </p>
          {crest.length > 0 && (
            <div className="mc-feat">
              <i className="seal" />
              <div>
                <span className="label">Brasão</span>
                <strong>{crest.map((a) => a.name).join(" · ")}</strong>
              </div>
            </div>
          )}
          <dl className="mc-kv">
            <div id="vekn">
              <dt>VEKN ID</dt>
              <dd>
                {player.veknId ?? (archon ? null : <span className="faint">Ainda não cadastrado.</span>)}
                {archon && !player.archonUid && (
                  <a className="btn-ghost mc-link-vekn" href="/api/auth/archon/start?vincular=1">
                    Vincular minha conta VEKN
                  </a>
                )}
                {player.archonUid && <small className="faint"> · conta VEKN vinculada</small>}
                {sp.vekn && VEKN_MSG[sp.vekn] && (
                  <p className={`msg ${sp.vekn === "ok" ? "ok" : "error"}`} role={sp.vekn === "ok" ? undefined : "alert"}>
                    {VEKN_MSG[sp.vekn]}
                  </p>
                )}
              </dd>
            </div>
            <div>
              <dt>No playgroup desde</dt>
              <dd>{since}</dd>
            </div>
            <div>
              <dt>Dias de jogo</dt>
              <dd>{mine.length}</dd>
            </div>
          </dl>
          <div className="mc-card-actions">
            <ProfileEditor
              name={player.name}
              bio={player.bio}
              clan={player.favoriteClan}
              featured={player.featuredAward}
              cover={player.coverCardName}
              coverImg={player.coverCardImg}
              awards={earned}
              cards={cardNames}
            />
            <Link className="btn-ghost" href={`/jogadores/${player.id}`}>Ver perfil público →</Link>
          </div>
        </aside>
        </EditModeProvider>

        <div className="mc-main">
          <div className="mc-row">
            {stepsDone < steps.length ? (
              <section className="panel mc-steps">
                <span className="mc-tag">Primeiros passos · {stepsDone} de {steps.length}</span>
                <div className="mc-bar gold"><i style={{ width: `${(stepsDone / steps.length) * 100}%` }} /></div>
                <ul>
                  {steps.map((s) => (
                    <li key={s.text} className={s.done ? "done" : ""}>
                      <span className="ck">{s.done ? "✓" : ""}</span>
                      {s.done ? s.text : <Link href={s.href}>{s.text}</Link>}
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <section className="panel mc-month">
                <h3>{summary ? `Seu ${MONTHS[Number(summary.month.slice(5)) - 1]}` : "Seu mês"}</h3>
                {summary && summary.now.days > 0 ? (
                  <div className="mc-month-grid">
                    <div><span className="label">Dias</span><strong>{summary.now.days}</strong><Delta now={summary.now.days} before={summary.before.days} /></div>
                    <div><span className="label">GW</span><strong>{summary.now.gw}</strong><Delta now={summary.now.gw} before={summary.before.gw} /></div>
                    <div><span className="label">VP</span><strong>{num(summary.now.vp)}</strong><Delta now={summary.now.vp} before={summary.before.vp} /></div>
                    <div><span className="label">Posição no mês</span><strong>{summary.now.position ? `${summary.now.position}º` : "—"}</strong><em className="eq">de {summary.now.players}</em></div>
                  </div>
                ) : (
                  <p className="faint">Você ainda não jogou neste mês.</p>
                )}
              </section>
            )}

            <section className="panel">
              <h3>Perto de conquistar</h3>
              {near.map((n) => (
                <div key={n.name} className="mc-progress">
                  <div><strong>{n.name}</strong><span className="dim">{n.have} de {n.need} {n.unit}</span></div>
                  <div className="mc-bar gold"><i style={{ width: `${Math.min(100, (n.have / n.need) * 100)}%` }} /></div>
                </div>
              ))}
              <div className="mc-progress">
                <div>
                  <strong>Meta do ano{player.yearGoal ? `: ${player.yearGoal} dias` : ""}</strong>
                  <span className="dim">{player.yearGoal ? `${yearDays} de ${player.yearGoal}` : <Link href="#preferencias">definir meta</Link>}</span>
                </div>
                {player.yearGoal && <div className="mc-bar"><i style={{ width: `${Math.min(100, (yearDays / player.yearGoal) * 100)}%` }} /></div>}
              </div>
            </section>
          </div>

          {stepsDone < steps.length && summary && summary.now.days > 0 && (
            <section className="panel mc-month">
              <h3>Seu {MONTHS[Number(summary.month.slice(5)) - 1]}</h3>
              <div className="mc-month-grid">
                <div><span className="label">Dias</span><strong>{summary.now.days}</strong><Delta now={summary.now.days} before={summary.before.days} /></div>
                <div><span className="label">GW</span><strong>{summary.now.gw}</strong><Delta now={summary.now.gw} before={summary.before.gw} /></div>
                <div><span className="label">VP</span><strong>{num(summary.now.vp)}</strong><Delta now={summary.now.vp} before={summary.before.vp} /></div>
                <div><span className="label">Posição no mês</span><strong>{summary.now.position ? `${summary.now.position}º` : "—"}</strong><em className="eq">de {summary.now.players}</em></div>
              </div>
            </section>
          )}

          <section className="panel" id="agenda">
            <div className="mc-head">
              <h3>Minha disponibilidade</h3>
              <span className="faint">Toque para marcar ou desmarcar. O organizador vê na hora.</span>
            </div>
            <div className="mc-days">
              {agenda.map((d) => {
                const day = closed.get(d);
                const on = markedSet.has(d);
                const w = new Date(`${d}T12:00:00Z`);
                return (
                  <form key={d} action={toggleAvailability} className={`mc-day ${on ? "on" : ""} ${day ? "closed" : ""}`}>
                    <input type="hidden" name="date" value={d} />
                    <input type="hidden" name="from" value="conta" />
                    <button type="submit">
                      <small>{WEEK[w.getUTCDay()]}</small>
                      <b>{d.slice(8)}</b>
                      <small>{MONTHS[w.getUTCMonth()].slice(0, 3)}</small>
                      <span className="st">{on ? (day ? "✓ Vou · jogo marcado" : "✓ Posso") : day ? "Jogo marcado · marcar" : "Marcar"}</span>
                      {countOn(d) > 0 && <span className="mc-day-n">{countOn(d) === 1 ? "1 pode" : `${countOn(d)} podem`}</span>}
                    </button>
                  </form>
                );
              })}
            </div>
          </section>

          {rv && (
            <section className="panel mc-rival">
              <h3>Seu rival na temporada</h3>
              <div className="mc-vs">
                <div><strong>Você</strong><small>{rv.myPosition}º · {rv.myGw} GW</small></div>
                <span>VS</span>
                <Link href={`/jogadores/${rv.playerId}`}><strong>{rv.playerName}</strong><small>{rv.position}º · {rv.gw} GW</small></Link>
              </div>
              <p className="faint">
                {rv.together > 0
                  ? `Na mesma mesa ${rv.together} ${rv.together === 1 ? "vez" : "vezes"}${rv.scored ? `. Você fez mais VP em ${rv.ahead} de ${rv.scored}.` : "."}`
                  : rv.myGw === rv.gw
                    ? "Empatados em GW. O próximo dia de jogo decide."
                    : `${Math.abs(rv.myGw - rv.gw)} GW separam vocês na classificação.`}
              </p>
            </section>
          )}

          <div className="mc-row">
            <section className="panel" id="preferencias">
              <h3>Preferências</h3>
              <form action={updatePreferences} className="mc-prefs">
                <label className="mc-switch">
                  <span>Decks novos entram como lista privada</span>
                  <input type="checkbox" name="newDecksPrivate" defaultChecked={player.newDecksPrivate} />
                </label>
                <label className="mc-switch">
                  <span>Mostrar meu histórico de dias no perfil público</span>
                  <input type="checkbox" name="showHistory" defaultChecked={player.showHistory} />
                </label>
                <label className="mc-switch">
                  <span>Meta de dias de jogo no ano</span>
                  <input type="number" name="yearGoal" min={1} max={60} defaultValue={player.yearGoal ?? ""} placeholder="—" className="mc-goal" />
                </label>
                <div className="mc-prefs-foot">
                  {sp.ok === "preferencias" && <small className="ok-inline">Preferências salvas.</small>}
                  <button type="submit" className="secondary">Salvar preferências</button>
                </div>
              </form>
            </section>

            <section className="panel" id="avisos">
              <div className="mc-head">
                <h3>
                  Avisos {unread > 0 && <span className="chip red">{unread} {unread === 1 ? "novo" : "novos"}</span>}
                </h3>
                {unread > 0 && (
                  <form action={markNotificationsRead}>
                    <button type="submit" className="linklike">Marcar como lidos</button>
                  </form>
                )}
              </div>
              {notes.length === 0 ? (
                <p className="faint">Nenhum aviso ainda. Dias de jogo marcados, conquistas e trocas de deck aparecem aqui.</p>
              ) : (
                <ul className="mc-notes">
                  {notes.map((n) => (
                    <li key={n.id} className={n.readAt ? "" : "new"}>
                      <span className="dot" />
                      <div>
                        {n.href ? <Link href={n.href}>{n.text}</Link> : n.text}
                        <small>{ago(n.createdAt)}</small>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="mc-row">
            <section className="panel" id="aparencia">
              <h3>Aparência e app</h3>
              <form action={setDisplay} className="mc-display">
                <div className="mc-seg" role="radiogroup" aria-label="Tema">
                  <label><input type="radio" name="theme" value="escuro" defaultChecked={theme !== "claro" && theme !== "auto"} /> Escuro</label>
                  <label><input type="radio" name="theme" value="claro" defaultChecked={theme === "claro"} /> Claro</label>
                  <label title="Segue o tema do celular ou do computador"><input type="radio" name="theme" value="auto" defaultChecked={theme === "auto"} /> Dia e noite</label>
                </div>
                <div className="mc-seg" role="radiogroup" aria-label="Tamanho do texto">
                  <label><input type="radio" name="text" value="normal" defaultChecked={textSize !== "grande"} /> Texto normal</label>
                  <label><input type="radio" name="text" value="grande" defaultChecked={textSize === "grande"} /> Texto maior</label>
                </div>
                <div className="mc-prefs-foot">
                  {sp.ok === "aparencia" && <small className="ok-inline">Aparência salva neste aparelho.</small>}
                  <button type="submit" className="secondary">Aplicar</button>
                </div>
              </form>
              <div className="mc-install">
                <strong>Instalar como app</strong>
                <InstallApp />
              </div>
              {pushPublicKey() && (
                <div className="mc-install" id="chamado">
                  <strong>Avisos no celular</strong>
                  <PushToggle publicKey={pushPublicKey()!} />
                </div>
              )}
            </section>

            <section className="panel" id="calendario">
              <h3>Meu calendário</h3>
              <p className="faint">Assine e os dias de jogo em que você marcou presença entram sozinhos na sua agenda do celular.</p>
              <div className="mc-data">
                <a className="btn-ghost" href={myGoogle} target="_blank" rel="noreferrer">Assinar no Google Agenda</a>
                <a className="btn-ghost" href={myFeed}>Assinar no iPhone ou Outlook</a>
              </div>
            </section>
          </div>

          <div className="mc-row">
            <section className="panel">
              <h3>Mandar mensagem ao organizador</h3>
              <ActionForm action={messageOrganizer} submitLabel="Enviar" className="mc-msg">
                <textarea name="text" rows={3} maxLength={500} placeholder="Uma sugestão, uma dúvida, um aviso de que vai atrasar..." required />
              </ActionForm>
            </section>

            <section className="panel" id="problema">
              <h3>Reportar um problema</h3>
              <p className="faint">O site está em beta. Algo não funcionou ou ficou estranho? Conte aqui que o organizador recebe na hora.</p>
              <ActionForm action={reportBug} submitLabel="Enviar report" className="mc-msg">
                <input name="where" maxLength={120} placeholder="Onde? ex.: Market Square, tela da mesa, celular" />
                <textarea name="text" rows={3} maxLength={1000} placeholder="O que você fez e o que aconteceu (ou o que esperava que acontecesse)" required />
              </ActionForm>
            </section>

            <section className="panel" id="dados">
              <h3>Seus dados e acesso</h3>
              <p className="faint">
                {protectedAccount
                  ? "Sua conta usa chave de acesso: a digital, o rosto ou o PIN do aparelho."
                  : "Crie uma chave de acesso para entrar com a digital, o rosto ou o PIN do aparelho, sem precisar de código."}
              </p>
              <p><Link className="btn-ghost" href="/minha-conta/acesso">{protectedAccount ? "Gerenciar chaves e recuperação" : "Criar chave de acesso"}</Link></p>
              {!protectedAccount && <details className="mc-code">
                <summary className="btn-ghost">Trocar meu código de acesso</summary>
                <p className="faint">Escolha um código seu para entrar no site, no lugar do que o organizador passou. Pelo menos 10 caracteres, misturando letras e números. Não use a mesma senha de outros sites. Maiúsculas e minúsculas contam igual.</p>
                <ActionForm action={changeOwnCode} submitLabel="Salvar código" className="mc-msg">
                  <input name="code" type="password" autoComplete="new-password" minLength={10} maxLength={40} placeholder="Novo código" required />
                  <input name="again" type="password" autoComplete="new-password" minLength={10} maxLength={40} placeholder="Repita o novo código" required />
                </ActionForm>
              </details>}
              <div className="mc-data">
                <a className="btn-ghost" href="/minha-conta/dados.csv" download>Baixar meus dados (planilha)</a>
                <form action={logoutEverywhere}>
                  <button type="submit" className="secondary">Sair de todos os aparelhos</button>
                </form>
                {player.deletionRequestedAt ? (
                  <form action={requestDeletion} className="mc-del">
                    <input type="hidden" name="cancel" value="1" />
                    <span className="faint">Exclusão pedida em {player.deletionRequestedAt.toLocaleDateString("pt-BR")}.</span>
                    <button type="submit" className="linklike">Cancelar pedido</button>
                  </form>
                ) : (
                  <details className="mc-del-box" open={sp.exclusao === "confirmar"}>
                    <summary className="linklike danger">Excluir minha conta</summary>
                    <div>
                      <p>
                        Ao pedir a exclusão, você sai de todos os aparelhos. Fique <b>30 dias sem entrar no site</b> e a conta é excluída:
                        saem seu nome, VEKN ID, foto, decks, conquistas e avisos. Os resultados das mesas ficam, sem o seu nome, para o histórico dos outros não mudar.
                      </p>
                      <p>Se entrar de novo antes disso, o pedido é cancelado. Baixe seus dados antes, se quiser guardar.</p>
                      <form action={requestDeletion} className="mc-del">
                        <label>
                          Para confirmar, escreva EXCLUIR
                          <input name="confirm" autoComplete="off" required />
                        </label>
                        <button type="submit" className="danger-btn">Pedir exclusão</button>
                      </form>
                      {sp.exclusao === "confirmar" && <p className="msg error">Escreva EXCLUIR para confirmar.</p>}
                    </div>
                  </details>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      <div className="mc-footer">
        <span className="faint">
          {missing > 0 ? (
            <Link href="/meus-jogos">{missing} {missing === 1 ? "dia de jogo está" : "dias de jogo estão"} sem deck informado →</Link>
          ) : (
            `${decks.length} ${decks.length === 1 ? "deck" : "decks"} em Meus decks`
          )}
        </span>
      </div>
    </div>
  );
}
