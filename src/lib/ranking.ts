// Cálculo da leaderboard, como nos torneios da VEKN: GW, depois VP, depois TP. Empate nos três divide a posição.

export type ResultRow = {
  playerId: number;
  playerName: string;
  veknId: string | null;
  tables: number;
  vp: number;
  gw: number;
  /** Tournament points (0 nos dias lançados sem mesas). */
  tp?: number;
  deckName: string | null;
};

export type Standing = {
  position: number;
  playerId: number;
  playerName: string;
  veknId: string | null;
  days: number;
  tables: number;
  vp: number;
  gw: number;
  tp: number;
  vpPerTable: number;
  gwRate: number;
  topDeck: string | null;
};

export function computeStandings(rows: ResultRow[], minTables = 0): Standing[] {
  const byPlayer = new Map<number, Omit<Standing, "position" | "vpPerTable" | "gwRate" | "topDeck"> & { decks: Map<string, number> }>();

  for (const r of rows) {
    let acc = byPlayer.get(r.playerId);
    if (!acc) {
      acc = { playerId: r.playerId, playerName: r.playerName, veknId: r.veknId, days: 0, tables: 0, vp: 0, gw: 0, tp: 0, decks: new Map() };
      byPlayer.set(r.playerId, acc);
    }
    acc.days += 1;
    acc.tables += r.tables;
    acc.vp += r.vp;
    acc.gw += r.gw;
    acc.tp += r.tp ?? 0;
    if (r.deckName) acc.decks.set(r.deckName, (acc.decks.get(r.deckName) ?? 0) + r.tables);
  }

  const list = [...byPlayer.values()]
    .filter((p) => p.tables >= minTables)
    .map((p) => {
      let topDeck: string | null = null;
      let best = -1;
      for (const [name, n] of p.decks) {
        if (n > best) {
          best = n;
          topDeck = name;
        }
      }
      const { decks: _decks, ...rest } = p;
      return {
        ...rest,
        vp: Math.round(rest.vp * 2) / 2,
        vpPerTable: rest.tables ? rest.vp / rest.tables : 0,
        gwRate: rest.tables ? rest.gw / rest.tables : 0,
        topDeck,
      };
    })
    .sort((a, b) => b.gw - a.gw || b.vp - a.vp || b.tp - a.tp || a.playerName.localeCompare(b.playerName, "pt-BR"));

  let position = 0;
  return list.map((p, i) => {
    const prev = list[i - 1];
    if (!prev || prev.gw !== p.gw || prev.vp !== p.vp || prev.tp !== p.tp) position = i + 1;
    return { position, ...p };
  });
}

export type ResultInput = { tables: number; vp: number; gw: number };

/** Valida o lançamento de um jogador num dia de jogo. Devolve a mensagem de erro ou null. */
export function validateResult({ tables, vp, gw }: ResultInput): string | null {
  if (!Number.isInteger(tables) || tables < 1) return "Mesas deve ser um número inteiro a partir de 1.";
  if (tables > 20) return "Mesas acima de 20 num dia: confira o número.";
  if (!Number.isInteger(gw) || gw < 0) return "GW deve ser um número inteiro a partir de 0.";
  if (gw > tables) return "GW não pode ser maior que o número de mesas.";
  if (!Number.isFinite(vp) || vp < 0) return "VP deve ser um número a partir de 0.";
  if (!Number.isInteger(vp * 2)) return "VP aceita só inteiros ou meio ponto (ex.: 2,5).";
  if (vp > tables * 5) return "VP acima do máximo possível (5 por mesa).";
  if (gw > 0 && vp < gw * 2) return "Cada GW exige pelo menos 2 VP na mesa.";
  return null;
}

export function parseDecimal(raw: FormDataEntryValue | null): number {
  if (raw === null) return NaN;
  const s = String(raw).trim().replace(",", ".");
  return s === "" ? NaN : Number(s);
}

export type DeckRow = { deckId: number; deckName: string; playerId: number; playerName: string; tables: number; vp: number; gw: number };
export type DeckStanding = { position: number; deckId: number; deckName: string; playerId: number; playerName: string; days: number; tables: number; vp: number; gw: number; gwRate: number };

/** Ranking de decks: cada deck cadastrado (com seu piloto), na mesma ordem da leaderboard. */
export function computeDeckStandings(rows: DeckRow[]): DeckStanding[] {
  const byDeck = new Map<number, Omit<DeckStanding, "position" | "gwRate">>();
  for (const r of rows) {
    let acc = byDeck.get(r.deckId);
    if (!acc) {
      acc = { deckId: r.deckId, deckName: r.deckName, playerId: r.playerId, playerName: r.playerName, days: 0, tables: 0, vp: 0, gw: 0 };
      byDeck.set(r.deckId, acc);
    }
    acc.days += 1;
    acc.tables += r.tables;
    acc.vp += r.vp;
    acc.gw += r.gw;
  }
  const list = [...byDeck.values()]
    .map((d) => ({ ...d, gwRate: d.tables ? d.gw / d.tables : 0 }))
    .sort((a, b) => b.gw - a.gw || b.vp - a.vp || b.tables - a.tables || a.deckName.localeCompare(b.deckName, "pt-BR"));
  let position = 0;
  return list.map((d, i) => {
    const prev = list[i - 1];
    if (!prev || prev.gw !== d.gw || prev.vp !== d.vp) position = i + 1;
    return { position, ...d };
  });
}
