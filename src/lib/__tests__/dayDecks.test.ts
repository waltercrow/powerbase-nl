import { describe, expect, it } from "vitest";
import { splitDayByDeck } from "../dayDecks";

const s = (round: number, playerId: number, vp: number, deckId: number | null) => ({ gameDayId: 1, round, tableNumber: 1, playerId, vp, deckId });
const c = (round: number, ok = true) => ({ gameDayId: 1, round, tableNumber: 1, championId: null, validatedAt: ok ? 1 : null });

describe("splitDayByDeck", () => {
  const day = { gameDayId: 1, playerId: 1, deckId: 10, tables: 2, vp: 4, gw: 1 };
  it("cada mesa conta para o deck declarado nela", () => {
    const rows = splitDayByDeck([day], [s(1, 1, 3, 10), s(1, 2, 1, null), s(2, 1, 1, 20), s(2, 2, 3, null)], [c(1), c(2)]);
    expect(rows).toEqual([{ ...day, tables: 1, vp: 3, gw: 1 }, { ...day, deckId: 20, tables: 1, vp: 1, gw: 0 }]);
  });
  it("sem declaração, tudo fica com o deck do dia", () => expect(splitDayByDeck([day], [s(1, 1, 3, null), s(1, 2, 1, null)], [c(1)])).toEqual([day]));
  it("mesa fora do placar não tira nada do deck do dia", () => expect(splitDayByDeck([day], [s(2, 1, 1, 20), s(2, 2, 3, null)], [c(2, false)])).toEqual([day]));
});
