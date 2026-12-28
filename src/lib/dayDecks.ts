import { tallyTables, type TallyClock, type TallySeat } from "./tally";

export type DayDeckRow = { gameDayId: number; playerId: number; deckId: number; tables: number; vp: number; gw: number };
export type DeckSeat = TallySeat & { gameDayId: number; deckId: number | null };

/**
 * Quem trocou de deck entre as mesas do dia: cada mesa conta para o deck declarado nela.
 * Mesa sem declaração (e total lançado à mão) fica com o deck informado no dia.
 */
export function splitDayByDeck(rows: DayDeckRow[], seats: DeckSeat[], clocks: (TallyClock & { gameDayId: number })[]): DayDeckRow[] {
  return rows.flatMap((r) => {
    const rest = { ...r };
    const others = new Map<number, DayDeckRow>();
    for (const s of seats) {
      if (s.gameDayId !== r.gameDayId || s.playerId !== r.playerId || s.deckId == null || s.deckId === r.deckId) continue;
      const here = (x: { gameDayId: number; round: number; tableNumber: number }) => x.gameDayId === s.gameDayId && x.round === s.round && x.tableNumber === s.tableNumber;
      const t = tallyTables(seats.filter(here), clocks.filter(here), true).get(s.playerId);
      if (!t || rest.tables < 1) continue;
      const o = others.get(s.deckId) ?? { ...r, deckId: s.deckId, tables: 0, vp: 0, gw: 0 };
      others.set(s.deckId, { ...o, tables: o.tables + 1, vp: o.vp + t.vp, gw: o.gw + t.gw });
      rest.tables -= 1;
      rest.vp = Math.max(0, rest.vp - t.vp);
      rest.gw = Math.max(0, rest.gw - t.gw);
    }
    return rest.tables > 0 ? [rest, ...others.values()] : [...others.values()];
  });
}
