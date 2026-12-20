import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { awardByKey } from "@/lib/awards";
import { shortDate, todayIso, MONTHS } from "@/lib/dates";
import { achievements } from "@/lib/profile";
import { allAwardRows, datedResultRows, pastGameDayDates, photoVersions } from "@/lib/queries";
import { computeDeckStandings, computeStandings } from "@/lib/ranking";
import { deckRowsForPeriod } from "@/lib/queries";
import { parsePeriod } from "@/lib/period";
import { isRetroOpen } from "@/lib/retro";
import { currentPlayer } from "@/lib/session";

const vp1 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default async function RetrospectivaPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const today = todayIso();
  const year = /^\d{4}$/.test((await searchParams).ano ?? "") ? (await searchParams).ano! : today.slice(0, 4);
  const me = await currentPlayer();
  const open = isRetroOpen(year, today);
  if (!open && !me?.isOrganizer) notFound();

  const [allRows, days, awards, deckRows, photos] = await Promise.all([
    datedResultRows(),
    pastGameDayDates(today),
    allAwardRows(),
    deckRowsForPeriod(parsePeriod(year)),
    photoVersions(),
  ]);
  const rows = allRows.filter((r) => r.date.startsWith(year));
  const yearDays = days.filter((d) => d.startsWith(year));
  const standings = computeStandings(rows);
  const podium = [1, 2, 3].map((pos) => standings.filter((s) => s.position === pos));
  const maxTables = Math.max(0, ...standings.map((s) => s.tables));
  const ironmen = standings.filter((s) => s.tables === maxTables && maxTables > 0);
  const deckOfYear = computeDeckStandings(deckRows)[0];
  const totalGw = rows.reduce((n, r) => n + r.gw, 0);

  // Conquistas ganhas no ano: as entregues pelo organizador e as automáticas.
  const yearAwards = awards.filter((a) => (a.date ?? "").startsWith(year));
  const conquests = [
    ...yearAwards.filter((a) => awardByKey.get(a.award)?.kind === "conquista").map((a) => ({ date: a.date!, rare: true, playerId: a.playerId, playerName: a.playerName, name: awardByKey.get(a.award)!.name, how: awardByKey.get(a.award)!.how })),
    ...standings.flatMap((s) =>
      achievements(allRows, s.playerId)
        .filter((b) => b.earnedOn?.startsWith(year))
        .map((b) => ({ date: b.earnedOn!, rare: false, playerId: s.playerId, playerName: s.playerName, name: b.name, how: b.how })),
    ),
  ];
  conquests.sort((a, b) => Number(b.rare) - Number(a.rare) || a.date.localeCompare(b.date));
  const highlights = yearAwards.filter((a) => awardByKey.get(a.award)?.kind === "destaque");
  const byMonth = new Map<number, typeof highlights>();
  for (const h of highlights) {
    const m = Number(h.date!.slice(5, 7));
    byMonth.set(m, [...(byMonth.get(m) ?? []), h]);
  }

  const Person = ({ id, name, size }: { id: number; name: string; size: number }) => (
    <Link href={`/jogadores/${id}?periodo=${year}`} className="rt-person">
      <Avatar playerId={id} name={name} version={photos.get(id)} size={size} />
      <strong>{name}</strong>
    </Link>
  );

  return (
    <div className="retro">
      {!open && <p className="notice">Prévia do organizador. A retrospectiva abre para todos em 1º de dezembro.</p>}
      <header className="rt-hero">
        <p className="rt-kicker">Retrospectiva</p>
        <h1>Temporada {year}</h1>
        <p className="rt-sub">
          {yearDays.length} dias de jogo · {standings.length} jogadores · {totalGw} GW
        </p>
      </header>

      {standings.length === 0 ? (
        <div className="lb-empty">Nenhum resultado lançado em {year}.</div>
      ) : (
        <>
          <section className="rt-podium">
            {[1, 0, 2].map((i) =>
              podium[i].length === 0 ? <div key={i} /> : (
                <div key={i} className={`rt-step p${i + 1}`}>
                  <span className="rt-place">{i + 1}º</span>
                  {podium[i].map((s) => (
                    <div key={s.playerId} className="rt-winner">
                      <Person id={s.playerId} name={s.playerName} size={i === 0 ? 112 : 76} />
                      <small>
                        {s.gw} GW · {vp1(s.vp)} VP · {s.tables} mesas
                      </small>
                    </div>
                  ))}
                  {i === 0 && <p className="rt-title">Campeão da temporada</p>}
                </div>
              ),
            )}
          </section>

          <section className="rt-cards">
            <div className="panel rt-award">
              <span className="label">Mais mesas jogadas</span>
              {ironmen.map((s) => (
                <Person key={s.playerId} id={s.playerId} name={s.playerName} size={48} />
              ))}
              <small>{maxTables} mesas na temporada</small>
            </div>
            {deckOfYear && (
              <div className="panel rt-award">
                <span className="label">Deck do ano</span>
                <strong className="deck">{deckOfYear.deckName}</strong>
                <small>
                  de {deckOfYear.playerName} · {deckOfYear.gw} GW em {deckOfYear.tables} mesas
                </small>
              </div>
            )}
          </section>

          {conquests.length > 0 && (
            <section className="rt-section">
              <h2>Conquistas do ano</h2>
              <ul className="rt-conquests">
                {conquests.map((c, i) => (
                  <li key={i} className={c.rare ? "rare" : ""}>
                    <i className="seal" />
                    <div>
                      <strong>{c.name}</strong> · <Link href={`/jogadores/${c.playerId}?periodo=${year}`}>{c.playerName}</Link>
                      <small>
                        {c.how} · {shortDate(c.date)}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {highlights.length > 0 && (
            <section className="rt-section">
              <h2>Destaques do ano</h2>
              <div className="rt-timeline">
                {[...byMonth.entries()].sort(([a], [b]) => a - b).map(([m, list]) => (
                  <div key={m} className="rt-month">
                    <h3>{MONTHS[m - 1]}</h3>
                    <ul>
                      {list.map((h) => {
                        const def = awardByKey.get(h.award)!;
                        return (
                          <li key={h.id}>
                            <span className="when">{shortDate(h.date!)}</span>
                            <strong>{def.key === "outro" ? h.note : def.name}</strong>
                            <small>
                              <Link href={`/jogadores/${h.playerId}?periodo=${year}`}>{h.playerName}</Link>
                              {def.key !== "outro" && (h.note ? ` · ${h.note}` : ` · ${def.how}`)}
                            </small>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
