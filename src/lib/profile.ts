// Números extras do perfil: evolução mês a mês, presença, recordes e conquistas.

import { computeStandings, type ResultRow } from "./ranking";

export type DatedRow = ResultRow & { date: string };

export type MonthPoint = { month: number; position: number | null; gw: number; players: number };

/** Posição ao fim de cada mês (acumulado da temporada) e GW feitos no mês. */
export function seasonEvolution(rows: DatedRow[], playerId: number, year: string): MonthPoint[] {
  const season = rows.filter((r) => r.date.startsWith(year));
  if (season.length === 0) return [];
  const lastMonth = Math.max(...season.map((r) => Number(r.date.slice(5, 7))));
  const points: MonthPoint[] = [];
  for (let m = 1; m <= lastMonth; m++) {
    const key = `${year}-${String(m).padStart(2, "0")}`;
    const upTo = season.filter((r) => r.date.slice(0, 7) <= key);
    const standings = computeStandings(upTo);
    points.push({
      month: m,
      position: standings.find((s) => s.playerId === playerId)?.position ?? null,
      gw: season.filter((r) => r.playerId === playerId && r.date.startsWith(key)).reduce((n, r) => n + r.gw, 0),
      players: standings.length,
    });
  }
  return points;
}

/** Em quantos dias de jogo esteve, a maior sequência e a sequência atual. */
export function attendance(days: string[], attended: Set<string>) {
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = attended.has(d) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return { played: days.filter((d) => attended.has(d)).length, total: days.length, longest, current: run };
}

export type Records = {
  bestDay: DatedRow | null;
  bestVpDay: DatedRow | null;
  bestDeck: { name: string; tables: number; gw: number; rate: number } | null;
};

export function personalRecords(mine: DatedRow[]): Records {
  const byGw = [...mine].sort((a, b) => b.gw - a.gw || b.vp - a.vp);
  const byVp = [...mine].sort((a, b) => b.vp - a.vp || b.gw - a.gw);
  const decks = new Map<string, { tables: number; gw: number }>();
  for (const r of mine) {
    if (!r.deckName) continue;
    const d = decks.get(r.deckName) ?? { tables: 0, gw: 0 };
    decks.set(r.deckName, { tables: d.tables + r.tables, gw: d.gw + r.gw });
  }
  const deckList = [...decks.entries()].map(([name, d]) => ({ name, ...d, rate: d.tables ? d.gw / d.tables : 0 }));
  // Com poucas mesas a taxa engana: prefere decks com 5 mesas ou mais.
  const pool = deckList.some((d) => d.tables >= 5) ? deckList.filter((d) => d.tables >= 5) : deckList;
  return {
    bestDay: byGw[0] && byGw[0].gw > 0 ? byGw[0] : null,
    bestVpDay: byVp[0] && byVp[0].vp > 0 ? byVp[0] : null,
    bestDeck: pool.sort((a, b) => b.rate - a.rate || b.tables - a.tables)[0] ?? null,
  };
}

export type Achievement = { key: string; name: string; how: string; earnedOn: string | null };

/** Conquistas da carreira toda no playgroup. earnedOn é a data em que foi conquistada. */
export function achievements(all: DatedRow[], days: string[], playerId: number): Achievement[] {
  const mine = all.filter((r) => r.playerId === playerId);
  const firstGw = mine.find((r) => r.gw > 0)?.date ?? null;
  const feast = mine.find((r) => r.gw >= 3)?.date ?? null;

  let tablesSum = 0;
  let veteran: string | null = null;
  const deckSeen = new Set<string>();
  let arsenal: string | null = null;
  for (const r of mine) {
    tablesSum += r.tables;
    if (!veteran && tablesSum >= 50) veteran = r.date;
    if (r.deckName) deckSeen.add(r.deckName);
    if (!arsenal && deckSeen.size >= 3) arsenal = r.date;
  }

  // Fiel: esteve em todos os dias de jogo de um mês que teve pelo menos 2.
  const attended = new Set(mine.map((r) => r.date));
  const months = new Map<string, string[]>();
  for (const d of days) months.set(d.slice(0, 7), [...(months.get(d.slice(0, 7)) ?? []), d]);
  let loyal: string | null = null;
  for (const list of months.values()) {
    if (list.length >= 2 && list.every((d) => attended.has(d))) {
      loyal = list[list.length - 1];
      break;
    }
  }

  // Príncipe: 1º lugar da temporada ao fim de algum mês.
  let prince: string | null = null;
  const monthKeys = [...new Set(all.map((r) => r.date.slice(0, 7)))].sort();
  for (const key of monthKeys) {
    const upTo = all.filter((r) => r.date.startsWith(key.slice(0, 4)) && r.date.slice(0, 7) <= key);
    if (computeStandings(upTo).some((s) => s.playerId === playerId && s.position === 1)) {
      prince = [...upTo].reverse()[0].date;
      break;
    }
  }

  return [
    { key: "primeiro", name: "Primeiro sangue", how: "Fazer o primeiro GW", earnedOn: firstGw },
    { key: "banquete", name: "Banquete", how: "3 GW ou mais num mesmo dia de jogo", earnedOn: feast },
    { key: "fiel", name: "Fiel ao domínio", how: "Ir a todos os dias de jogo de um mês", earnedOn: loyal },
    { key: "principe", name: "Príncipe da cidade", how: "Terminar um mês em 1º na temporada", earnedOn: prince },
    { key: "veterano", name: "Ancião", how: "Jogar 50 mesas", earnedOn: veteran },
    { key: "arsenal", name: "Arsenal", how: "Jogar com 3 decks diferentes", earnedOn: arsenal },
  ];
}
