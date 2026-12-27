import { describe, expect, it } from "vitest";
import { elapsedAt, finalVps, shortNames, tablePoints, tableWinner } from "../seating";

const t = (vps: number[]) => vps.map((vp, i) => ({ playerId: i + 1, vp }));

describe("tablePoints (TP das regras de torneio da VEKN)", () => {
  it("mesa de 5: 60, 48, 36, 24, 12 pela ordem de VP", () => {
    const tp = tablePoints(t([1, 3, 0.5, 0, 0.5].map((v) => v)));
    expect(tp.get(2)).toBe(60);
    expect(tp.get(1)).toBe(48);
    expect(tp.get(3)).toBe(30); // empate em 0,5: (36 + 24) / 2
    expect(tp.get(5)).toBe(30);
    expect(tp.get(4)).toBe(12);
  });
  it("mesa de 4: o 3º lugar (36) fica vago", () => {
    const tp = tablePoints(t([4, 0, 0, 0]));
    expect(tp.get(1)).toBe(60);
    expect(tp.get(2)).toBe(28); // (48 + 24 + 12) / 3
  });
  it("empate no topo divide 60 e 48", () => {
    const tp = tablePoints(t([2, 2, 1, 0, 0]));
    expect(tp.get(1)).toBe(54);
    expect(tp.get(2)).toBe(54);
  });
});

describe("finalVps", () => {
  it("último na mesa ganha +1", () => {
    const seats = [
      { seat: 1, playerId: 1, outAt: null, oustedBy: null },
      { seat: 2, playerId: 2, outAt: 1, oustedBy: 1 },
      { seat: 3, playerId: 3, outAt: 2, oustedBy: 1 },
    ];
    expect(finalVps(seats).get(1)).toBe(3);
  });
  it("tempo esgotado: ½ para cada um que ficou", () => {
    const seats = [
      { seat: 1, playerId: 1, outAt: null, oustedBy: null },
      { seat: 2, playerId: 2, outAt: null, oustedBy: null },
      { seat: 3, playerId: 3, outAt: 1, oustedBy: 2 },
    ];
    const vp = finalVps(seats);
    expect(vp.get(1)).toBe(0.5);
    expect(vp.get(2)).toBe(1.5);
  });
});

describe("tableWinner", () => {
  it("precisa de 2 VP e ser o único no topo", () => {
    expect(tableWinner(t([2, 1, 0]))).toBe(1);
    expect(tableWinner(t([1.5, 1, 0]))).toBeNull();
    expect(tableWinner(t([2, 2, 1]))).toBeNull();
  });
});

describe("elapsedAt", () => {
  it("eliminação antes de o relógio parar conta só o tempo até ela", () => {
    const c = { durationMin: 120, startedAt: 0, pausedAt: 85 * 60_000, pausedMs: 0 };
    expect(elapsedAt(c, 40 * 60_000)).toBe(40 * 60_000);
    expect(elapsedAt(c, 90 * 60_000)).toBe(85 * 60_000);
  });
});

describe("shortNames", () => {
  it("só diferencia quem tem o mesmo primeiro nome", () => {
    const m = shortNames([{ playerId: 1, name: "Fernanda Lima" }, { playerId: 2, name: "Fernanda Souza" }, { playerId: 3, name: "Bruno Reis" }]);
    expect([...m.values()]).toEqual(["Fernanda L.", "Fernanda S.", "Bruno"]);
  });
});
