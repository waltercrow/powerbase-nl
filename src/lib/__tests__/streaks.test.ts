import { describe, expect, it } from "vitest";
import { bloodStreaks, winMethodCounts } from "../streaks";

describe("bloodStreaks", () => {
  it("conta vitórias seguidas e mesas sem ser eliminado, em ordem de data e partida", () => {
    const s = bloodStreaks([
      { date: "2027-01-10", round: 2, won: true, ousted: false },
      { date: "2027-01-10", round: 1, won: true, ousted: false },
      { date: "2027-01-03", round: 1, won: false, ousted: true },
      { date: "2027-01-17", round: 1, won: false, ousted: false },
      { date: "2027-01-24", round: 1, won: true, ousted: false },
    ]);
    expect(s.wins).toEqual({ best: 2, current: 1 });
    expect(s.survived).toEqual({ best: 4, current: 4 });
  });
});

describe("winMethodCounts", () => {
  it("conta só as mesas vencidas", () => {
    const c = winMethodCounts([
      { won: true, winMethod: "bleed" },
      { won: true, winMethod: "bleed" },
      { won: false, winMethod: "voto" },
      { won: true, winMethod: null },
    ]);
    expect(c.get("bleed")).toBe(2);
    expect(c.get("voto")).toBeUndefined();
    expect(c.get("")).toBe(1);
  });
});
