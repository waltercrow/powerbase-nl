import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { KINDS, championshipYears, seasonView, type ChampionshipView } from "@/lib/championships";
import { MONTHS, MONTHS_SHORT, capitalize, shortDate, todayIso } from "@/lib/dates";
import { photoVersions } from "@/lib/queries";
import { currentPlayer } from "@/lib/session";

export const metadata = { title: "Campeonatos · Powerbase NL" };
export const dynamic = "force-dynamic";

const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function Spoils({ c }: { c: ChampionshipView }) {
  if (!c.winnerPrize && !c.participantPrize) return null;
  return (
    <div className="cp-spoils">
      <h4>Espólios</h4>
      {c.winnerPrize && (
        <p>
          <small>Campeão</small>
          {c.winnerPrize}
        </p>
      )}
      {c.participantPrize && (
        <p>
          <small>Quem participa</small>
          {c.participantPrize}
        </p>
      )}
    </div>
  );
}

/** A temporada do playgroup: os pontos corridos do ano, os torneios grandes e o campeonato anual. */
export default async function CampeonatosPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const today = todayIso();
  const thisYear = Number(today.slice(0, 4));
  const years = await championshipYears();
  const raw = (await searchParams).ano;
  const year = /^\d{4}$/.test(raw ?? "") ? Number(raw) : (years.includes(thisYear) ? thisYear : (years.find((y) => y > thisYear) ?? years.at(-1) ?? thisYear));
  const [list, photos, me] = await Promise.all([seasonView(year), photoVersions(), currentPlayer()]);
  // Fora do site por enquanto: só o organizador vê, como prévia, até decidir como divulgar.
  if (!me?.isOrganizer) notFound();
  const running = list.filter((c) => c.kind === "pontos");
  const events = list.filter((c) => c.kind !== "pontos").sort((a, b) => (a.month ?? 0) - (b.month ?? 0));
  const curMonth = year === thisYear ? Number(today.slice(5, 7)) : year < thisYear ? 13 : 0;
  const byMonth = new Map<number, ChampionshipView[]>();
  for (const e of events) byMonth.set(e.month!, [...(byMonth.get(e.month!) ?? []), e]);

  return (
    <>
      <p className="notice">Prévia do organizador: esta página está fora do menu e só você vê.</p>
      <h1>Campeonatos {year}</h1>
      <p className="muted">
        Todos os jogos do ano somam pontos. Além deles, a temporada tem os torneios grandes e o campeonato do ano, cada um com os seus espólios.
        {me?.isOrganizer && (
          <>
            {" "}
            <Link href={`/organizador/campeonatos?ano=${year}`}>Editar campeonatos</Link>
          </>
        )}
      </p>
      {years.length > 1 && (
        <nav className="cp-years">
          {years.map((y) => (
            <Link key={y} href={`/campeonatos?ano=${y}`} className={y === year ? "on" : undefined}>
              {y}
            </Link>
          ))}
        </nav>
      )}

      {list.length === 0 && <p className="card">Os campeonatos de {year} ainda não foram definidos.</p>}

      {list.length > 0 && (
        <ol className="cp-year" aria-label={`Calendário de ${year}`}>
          {MONTHS_SHORT.map((m, i) => {
            const evs = byMonth.get(i + 1) ?? [];
            return (
              <li key={m} className={`${evs.length ? "ev" : ""}${i + 1 === curMonth ? " now" : ""}${i + 1 < curMonth ? " past" : ""}`}>
                <small>{m}</small>
                {evs.map((e) => (
                  <b key={e.id} className={e.kind}>{e.name}</b>
                ))}
              </li>
            );
          })}
        </ol>
      )}

      {running.map((c) => (
        <section key={c.id} className="card cp-card cp-running">
          <span className="tn-badge">{KINDS.pontos.label} · o ano inteiro</span>
          <h2>{c.name}</h2>
          {c.description && <p className="muted">{c.description}</p>}
          {c.top.length > 0 ? (
            <ol className="cp-top">
              {c.top.map((s) => (
                <li key={s.playerId}>
                  <span className="cp-pos">{s.position}º</span>
                  <Avatar playerId={s.playerId} name={s.playerName} version={photos.get(s.playerId)} size={28} />
                  <Link href={`/jogadores/${s.playerId}?periodo=${year}`}>{s.playerName}</Link>
                  <span className="faint">
                    {s.gw} GW · {fmt(s.vp)} VP
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="faint">O placar começa no primeiro jogo do ano.</p>
          )}
          <p>
            <Link href={`/leaderboard?periodo=${year}`}>Ver o placar completo</Link>
            {c.players > 0 && <span className="faint"> · {c.players} jogadores pontuaram</span>}
          </p>
          <Spoils c={c} />
        </section>
      ))}

      <div className="cp-events">
        {events.map((c) => {
          const past = c.month! < curMonth;
          const status = c.winner ? "Encerrado" : c.month === curMonth ? "Este mês" : past ? "Sem resultado lançado" : "Em breve";
          return (
            <section key={c.id} className={`card cp-card cp-${c.kind}`}>
              <span className="tn-badge">
                {KINDS[c.kind]?.label ?? c.kind} · {capitalize(MONTHS[c.month! - 1])}
              </span>
              <h2>{c.name}</h2>
              {c.description && <p className="muted">{c.description}</p>}
              <p className="cp-status">
                {status}
                {c.day && <> · {shortDate(c.day.date)}</>}
                {c.players > 0 && <> · {c.players} jogadores</>}
              </p>
              {c.winner && (
                <p className="cp-winner">
                  <Avatar playerId={c.winner.playerId} name={c.winner.name} version={photos.get(c.winner.playerId)} size={36} />
                  <span>
                    <small>Campeão</small>
                    <Link href={`/jogadores/${c.winner.playerId}`}>{c.winner.name}</Link>
                  </span>
                </p>
              )}
              {c.day?.kind === "torneio" && <Link href={`/torneios/${c.day.id}`}>Classificação do torneio</Link>}
              <Spoils c={c} />
            </section>
          );
        })}
      </div>
    </>
  );
}
