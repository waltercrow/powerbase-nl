import { describe, expect, it } from "vitest";
import { tallyTables } from "../tally";
import { computeTiming, type MyTable } from "../myStats";

const seats = [
  { round: 1, tableNumber: 1, playerId: 1, vp: 3 },
  { round: 1, tableNumber: 1, playerId: 2, vp: 1 },
  { round: 1, tableNumber: 1, playerId: 3, vp: 0 },
  { round: 1, tableNumber: 2, playerId: 4, vp: 2 },
  { round: 1, tableNumber: 2, playerId: 5, vp: 1 },
  { round: 1, tableNumber: 2, playerId: 6, vp: 0 },
  { round: 1, tableNumber: 3, playerId: 7, vp: null },
];

describe("tallyTables", () => {
  it("parcial soma todas as mesas encerradas", () => {
    const t = tallyTables(seats, []);
    expect(t.get(1)).toMatchObject({ tables: 1, vp: 3, gw: 1 });
    expect(t.get(4)).toMatchObject({ tables: 1, vp: 2, gw: 1 });
    expect(t.has(7)).toBe(false);
  });
  it("placar oficial conta só as mesas validadas", () => {
    const t = tallyTables(seats, [{ round: 1, tableNumber: 1, championId: null, validatedAt: new Date() }], true);
    expect([...t.keys()].sort()).toEqual([1, 2, 3]);
  });
  it("destaque escolhido não muda o GW: vale a conta da VEKN", () => {
    const t = tallyTables(seats, [{ round: 1, tableNumber: 2, championId: 5 }]);
    expect(t.get(5)?.gw).toBe(0);
    expect(t.get(4)?.gw).toBe(1);
  });
  it("sem 2 VP ninguém leva o GW", () => {
    const t = tallyTables(
      [
        { round: 1, tableNumber: 1, playerId: 1, vp: 1.5 },
        { round: 1, tableNumber: 1, playerId: 2, vp: 1 },
      ],
      [{ round: 1, tableNumber: 1, championId: 1 }],
    );
    expect(t.get(1)?.gw).toBe(0);
  });
});

const base: MyTable = { gameDayId: 1, date: "2026-12-27", seat: 1, size: 5, vp: 0, won: false, minutesAlive: null, ousted: false, oustedBy: null, ousts: [], deckId: null, deckName: null, opponents: [] };

describe("computeTiming", () => {
  it("aponta eliminação cedo", () => {
    const t = computeTiming([
      { ...base, ousted: true, minutesAlive: 20, tableMin: 120 },
      { ...base, ousted: true, minutesAlive: 25, tableMin: 110 },
      { ...base, ousted: false, tableMin: 100, firstVpMin: 30, won: true, vp: 3 },
    ]);
    expect(t.clocked).toBe(3);
    expect(t.phases.early).toBe(2);
    expect(t.notes.some((n) => n.kind === "warn" && /primeiro terço/.test(n.text))).toBe(true);
  });
  it("sem relógio não diagnostica", () => {
    expect(computeTiming([base, base, base]).clocked).toBe(0);
  });
});
