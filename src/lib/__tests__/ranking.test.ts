import { describe, expect, it } from "vitest";
import { computeStandings, parseDecimal, validateResult, type ResultRow } from "../ranking";

const row = (playerId: number, playerName: string, tables: number, vp: number, gw: number, deckName: string | null = null): ResultRow => ({
  playerId, playerName, veknId: null, tables, vp, gw, deckName,
});

describe("computeStandings", () => {
  it("soma por jogador e ordena por GW e depois VP", () => {
    const s = computeStandings([
      row(1, "Ana", 3, 5, 1), row(2, "Bruno", 3, 7, 1), row(3, "Caio", 2, 4, 2),
      row(1, "Ana", 2, 3, 1),
    ]);
    expect(s.map((p) => [p.playerName, p.position, p.gw, p.vp])).toEqual([
      ["Ana", 1, 2, 8], ["Caio", 2, 2, 4], ["Bruno", 3, 1, 7],
    ]);
    expect(s[0].days).toBe(2);
    expect(s[0].tables).toBe(5);
  });

  it("empate em GW e VP divide a posição", () => {
    const s = computeStandings([row(1, "Ana", 3, 4, 1), row(2, "Bia", 3, 4, 1), row(3, "Caio", 3, 2, 0)]);
    expect(s.map((p) => p.position)).toEqual([1, 1, 3]);
  });

  it("aplica o mínimo de mesas", () => {
    const s = computeStandings([row(1, "Ana", 3, 4, 1), row(2, "Bia", 1, 4, 1)], 2);
    expect(s.map((p) => p.playerName)).toEqual(["Ana"]);
  });

  it("deck mais jogado conta mesas", () => {
    const s = computeStandings([row(1, "Ana", 1, 1, 0, "Tremere"), row(1, "Ana", 3, 1, 0, "Malkavian"), row(1, "Ana", 1, 1, 0, "Tremere")]);
    expect(s[0].topDeck).toBe("Malkavian");
  });
});

describe("validateResult", () => {
  it("aceita um resultado válido com meio ponto", () => {
    expect(validateResult({ tables: 3, vp: 4.5, gw: 1 })).toBeNull();
  });
  it.each([
    [{ tables: 0, vp: 0, gw: 0 }, "Mesas"],
    [{ tables: 2, vp: 5, gw: 3 }, "GW não pode"],
    [{ tables: 1, vp: 6, gw: 0 }, "máximo"],
    [{ tables: 2, vp: 1.3, gw: 0 }, "meio ponto"],
    [{ tables: 2, vp: 3, gw: 2 }, "2 VP"],
  ])("rejeita %o", (input, msg) => {
    expect(validateResult(input)).toContain(msg);
  });
});

describe("parseDecimal", () => {
  it("aceita vírgula", () => {
    expect(parseDecimal("2,5")).toBe(2.5);
    expect(Number.isNaN(parseDecimal(""))).toBe(true);
  });
});
