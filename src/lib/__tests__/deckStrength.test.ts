import { describe, expect, it } from "vitest";
import { BASE_RATING, rateTables } from "../deckStrength";

describe("rateTables", () => {
  it("o vencedor sobe, o último desce e a soma fica igual", () => {
    const { rating, history } = rateTables([
      { date: "2027-01-01", round: 1, tableNumber: 1, seats: [
        { key: "a", vp: 3, won: true },
        { key: "b", vp: 1, won: false },
        { key: "c", vp: 1, won: false },
        { key: "d", vp: 0, won: false },
      ] },
    ]);
    expect(rating.get("a")!).toBeGreaterThan(BASE_RATING);
    expect(rating.get("d")!).toBeLessThan(BASE_RATING);
    expect(rating.get("b")).toBe(rating.get("c"));
    const sum = ["a", "b", "c", "d"].reduce((n, k) => n + rating.get(k)!, 0);
    expect(Math.abs(sum - 4 * BASE_RATING)).toBeLessThan(0.5);
    expect(history.get("a")).toHaveLength(1);
  });
});
