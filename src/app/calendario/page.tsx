import Link from "next/link";
import { Convocation } from "@/components/Convocation";
import { headers } from "next/headers";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { cancelClosedDate, closeDate, toggleAvailability, updateClosedDate } from "@/app/actions/calendar";
import { Avatar } from "@/components/Avatar";
import { getDb, schema } from "@/db";
import { QUORUM, googleEventUrl, monthGrid, shiftMonth } from "@/lib/calendar";
import { MONTHS, WEEKDAYS, capitalize, todayIso, weekday } from "@/lib/dates";
import { photoVersions } from "@/lib/queries";
import { currentPlayer } from "@/lib/session";

const WEEK_HEAD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const ERRORS: Record<string, string> = {
  ocupado: "Já existe um dia de jogo nessa data.",
  resultados: "Esse dia já tem resultados lançados. Apague os resultados antes de cancelar.",
};

export default async function CalendarioPage({ searchParams }: { searchParams: Promise<{ mes?: string; dia?: string; erro?: string }> }) {
  const sp = await searchParams;
  const today = todayIso();
  const monthKey = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : (sp.dia ?? today).slice(0, 7);
  const [year, month] = monthKey.split("-").map(Number);
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(sp.dia ?? "") ? sp.dia! : null;
  const weeks = monthGrid(year, month);
  const from = `${monthKey}-01`;
  // Último dia do mês de verdade (fevereiro não tem dia 31, e o banco recusa a data).
  const to = `${monthKey}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`;

  const me = await currentPlayer();
  const db = await getDb();
  const [votes, days, players] = await Promise.all([
    db.select().from(schema.availability).where(and(gte(schema.availability.date, from), lte(schema.availability.date, to))),
    db.select().from(schema.gameDays).where(and(gte(schema.gameDays.date, from), lte(schema.gameDays.date, to))),
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players).where(eq(schema.players.active, true)).orderBy(asc(schema.players.name)),
  ]);
  const nameOf = new Map(players.map((p) => [p.id, p.name]));
  const votesBy = new Map<string, number[]>();
  for (const v of votes) if (nameOf.has(v.playerId)) votesBy.set(v.date, [...(votesBy.get(v.date) ?? []), v.playerId]);
  const dayBy = new Map(days.map((d) => [d.date, d]));
  const selVotes = selected ? (votesBy.get(selected) ?? []) : [];
  const selDay = selected ? dayBy.get(selected) : undefined;
  const photos = await photoVersions(selVotes);

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const feed = `webcal://${host}/calendario.ics`;
  const googleSubscribe = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(feed)}`;

  const cellHref = (d: string) => `/calendario?mes=${monthKey}&dia=${d}`;

  return (
    <div className="cal">
      <div className="lb-head">
        <div>
          <h1>Calendário</h1>
          <p className="lb-sub">Marque os dias em que você pode jogar. O organizador fecha as datas.</p>
        </div>
        <div className="cal-subscribe">
          <a className="btn-ghost" href={googleSubscribe} target="_blank" rel="noreferrer">
            Assinar no Google Agenda
          </a>
          <a className="btn-ghost" href={feed}>
            Apple / Outlook
          </a>
        </div>
      </div>

      <div className="cal-layout">
        <section className="cal-month">
          <div className="cal-nav">
            <Link href={`/calendario?mes=${shiftMonth(monthKey, -1)}`} aria-label="Mês anterior">‹</Link>
            <h2>
              {capitalize(MONTHS[month - 1])} <span>{year}</span>
            </h2>
            <Link href={`/calendario?mes=${shiftMonth(monthKey, 1)}`} aria-label="Próximo mês">›</Link>
          </div>
          <div className="cal-grid">
            {WEEK_HEAD.map((w) => (
              <div key={w} className="cal-wd">{w}</div>
            ))}
            {weeks.flat().map((d, i) => {
              if (!d) return <div key={`x${i}`} className="cal-day empty" />;
              const n = votesBy.get(d)?.length ?? 0;
              const mine = me ? (votesBy.get(d) ?? []).includes(me.id) : false;
              const game = dayBy.get(d);
              const cls = ["cal-day", d < today && "past", d === today && "today", game && "game", mine && "mine", d === selected && "sel"].filter(Boolean).join(" ");
              return (
                <Link key={d} href={cellHref(d)} className={cls}>
                  <span className="num">{Number(d.slice(8))}</span>
                  {n >= QUORUM && <span className="seal" title="Quórum fechado" />}
                  {game && <span className="tag">Jogo{game.startTime ? ` ${game.startTime}` : ""}</span>}
                  {n > 0 && (
                    <span className="votes">
                      {n} {n === 1 ? "pode" : "podem"}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
          <div className="cal-legend">
            <span><i className="lg mine" /> Você marcou</span>
            <span><i className="lg game" /> Jogo marcado</span>
            <span><i className="lg seal" /> Quórum</span>
          </div>
        </section>

        <aside className="cal-panel">
          {!selected ? (
            <p className="faint">Escolha um dia no calendário para ver quem pode jogar{me ? " e marcar a sua disponibilidade" : ""}.</p>
          ) : (
            <>
              <h3>
                {capitalize(WEEKDAYS[weekday(selected)])}, {Number(selected.slice(8))} de {MONTHS[Number(selected.slice(5, 7)) - 1]}
                {selVotes.length >= QUORUM && <span className="seal big" title="Quórum fechado" />}
              </h3>
              {sp.erro && ERRORS[sp.erro] && <p className="msg error">{ERRORS[sp.erro]}</p>}

              {selDay ? (
                <div className="cal-game">
                  <strong>{selDay.kind === "torneio" ? `Torneio: ${selDay.tournamentName}` : "Jogo marcado"}</strong>
                  <span>
                    {selDay.startTime || "Horário a definir"}
                    {selDay.location && ` · ${selDay.location}`}
                  </span>
                  <div className="cal-game-actions">
                    <a className="btn-ghost" href={googleEventUrl(selDay)} target="_blank" rel="noreferrer">
                      Adicionar ao Google Agenda
                    </a>
                    {selDay.kind === "torneio" && me && (
                      <Link className="btn-ghost" href={`/torneios/${selDay.id}`}>Classificação do torneio</Link>
                    )}
                  </div>
                </div>
              ) : (
                <p className="faint">Data ainda não fechada.</p>
              )}
              {selDay?.kind === "torneio" && <Convocation day={selDay} me={me} today={today} back={`/calendario?dia=${selDay.date}`} compact />}

              {selected >= today &&
                (me ? (
                  <form action={toggleAvailability}>
                    <input type="hidden" name="date" value={selected} />
                    {selVotes.includes(me.id) ? (
                      <button type="submit" className="secondary wide">Não posso mais neste dia</button>
                    ) : (
                      <button type="submit" className="wide">Estou disponível</button>
                    )}
                  </form>
                ) : (
                  <p>
                    <Link href="/entrar">Entre</Link> para marcar sua disponibilidade.
                  </p>
                ))}

              <h4>
                {selVotes.length === 0 ? "Ninguém marcou ainda" : `${selVotes.length} ${selVotes.length === 1 ? "pode jogar" : "podem jogar"}`}
              </h4>
              <ul className="cal-people">
                {selVotes.map((id) => (
                  <li key={id}>
                    <Avatar playerId={id} name={nameOf.get(id) ?? ""} version={photos.get(id)} size={28} />
                    {nameOf.get(id)}
                  </li>
                ))}
              </ul>

              {me?.isOrganizer && (
                <div className="cal-org">
                  <h4>Organizador</h4>
                  {selDay ? (
                    <>
                      <form action={updateClosedDate} className="cal-form">
                        <input type="hidden" name="id" value={selDay.id} />
                        <label>Data <input type="date" name="date" defaultValue={selDay.date} required /></label>
                        <label>Horário <input type="time" name="startTime" defaultValue={selDay.startTime} /></label>
                        <label className="full">Local <input name="location" defaultValue={selDay.location} /></label>
                        <button type="submit" className="wide">Salvar alterações</button>
                      </form>
                      <form action={cancelClosedDate}>
                        <input type="hidden" name="id" value={selDay.id} />
                        <button type="submit" className="secondary wide">Reabrir data (cancelar jogo)</button>
                      </form>
                      <Link className="cal-link" href={`/organizador/dias/${selDay.id}`}>Lançar resultados deste dia →</Link>
                    </>
                  ) : (
                    <form action={closeDate} className="cal-form">
                      <input type="hidden" name="date" value={selected} />
                      <label>Horário <input type="time" name="startTime" defaultValue="19:00" /></label>
                      <label>Local <input name="location" /></label>
                      <button type="submit" className="wide">Fechar data</button>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
