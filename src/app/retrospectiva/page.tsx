import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { awardCatalog } from "@/lib/awardCatalog";
import { MONTHS, shortDate, todayIso } from "@/lib/dates";
import { allAwardRows, datedResultRows, pastGameDayDates, photoVersions } from "@/lib/queries";
import { computeDeckStandings, computeStandings } from "@/lib/ranking";
import { deckRowsForPeriod } from "@/lib/queries";
import { parsePeriod } from "@/lib/period";
import { isRetroOpen } from "@/lib/retro";
import { currentPlayer } from "@/lib/session";
import { loadRetroBlock } from "@/lib/retroData";
import { RetroBlock } from "./RetroBlock";

const vp1 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default async function RetrospectivaPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const today = todayIso();
  const year = /^\d{4}$/.test((await searchParams).ano ?? "") ? (await searchParams).ano! : today.slice(0, 4);
  const me = await currentPlayer();
  const open = isRetroOpen(year, today);
  if (!open && !me?.isOrganizer) notFound();

  const [block, allRows, days, awards, deckRows, photos] = await Promise.all([
    loadRetroBlock(Number(year)),
    datedResultRows(),
    pastGameDayDates(today),
    allAwardRows(),
    deckRowsForPeriod(parsePeriod(year)),
    photoVersions(),
  ]);
  const rows = allRows.filter((r) => r.date.startsWith(year));
  const awardByKey = await awardCatalog();
  const yearDays = days.filter((d) => d.startsWith(year));
  const standings = computeStandings(rows);
  const podium = [1, 2, 3].map((pos) => standings.filter((s) => s.position === pos));
  const maxTables = Math.max(0, ...standings.map((s) => s.tables));
  const ironmen = standings.filter((s) => s.tables === maxTables && maxTables > 0);
  const deckOfYear = computeDeckStandings(deckRows)[0];
  const totalGw = rows.reduce((n, r) => n + r.gw, 0);
  const archetypes = new Map<string, { tables: number; gw: number; players: Set<number> }>();
  for (const r of deckRows) {
    if (!r.archetype) continue;
    const a = archetypes.get(r.archetype) ?? { tables: 0, gw: 0, players: new Set<number>() };
    a.tables += r.tables;
    a.gw += r.gw;
    a.players.add(r.playerId);
    archetypes.set(r.archetype, a);
  }
  const topArchetype = [...archetypes.entries()].sort(([, a], [, b]) => b.tables - a.tables || b.gw - a.gw)[0];

  const yearAwards = awards.filter((a) => (a.date ?? "").startsWith(year));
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
      {!open && <p className="notice">Prévia do organizador. A retrospectiva abre para todos em 16 de dezembro.</p>}
      <header className="rt-hero">
        <p className="rt-kicker">Retrospectiva</p>
        <h1>Temporada {year}</h1>
        <p className="rt-sub">
          {yearDays.length} dias de jogo · {standings.length} jogadores · {totalGw} GW
        </p>
        {me && standings.some((s) => s.playerId === me.id) && (
          <Link href={`/retrospectiva/wrapped?ano=${year}`} className="rt-cta">
            Retrato: o seu ano na Jyhad →
          </Link>
        )}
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
            {topArchetype && (
              <div className="panel rt-award">
                <span className="label">Arquétipo mais jogado</span>
                <strong className="deck">{topArchetype[0]}</strong>
                <small>
                  {topArchetype[1].tables} mesas · {topArchetype[1].gw} GW · {topArchetype[1].players.size}{" "}
                  {topArchetype[1].players.size === 1 ? "jogador" : "jogadores"}
                </small>
              </div>
            )}
          </section>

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
      <RetroBlock data={block} year={Number(year)} isOrganizer={Boolean(me?.isOrganizer)} />
    </div>
  );
}
