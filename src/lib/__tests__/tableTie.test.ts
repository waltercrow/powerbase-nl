import { describe, expect, it } from "vitest";
import { tableTie } from "../seating";

const t = (...s: [vp: number | null, out?: number][]) => s.map(([vp, out], i) => ({ playerId: i + 1, vp, outAt: out ?? null }));

describe("tableTie", () => {
  it("todos ficaram na mesa com ½ VP", () => expect(tableTie(t([0.5], [0.5], [0.5], [0.5]))).toEqual([1, 2, 3, 4]));
  it("dividiram o maior VP, mesmo com 2 ou mais", () => expect(tableTie(t([2], [2], [0], [0]))).toEqual([1, 2]));
  it("quem ficou empata, mesmo se um deles eliminou alguém", () => expect(tableTie(t([1.5], [0.5], [0, 5], [0.5]))).toEqual([1, 2, 4]));
  it("com vencedor não é empate", () => expect(tableTie(t([2.5], [0.5], [0, 5], [0, 6]))).toEqual([]));
  it("sem VP, sem resultado ou com um só no topo não é empate", () => {
    expect(tableTie(t([0], [0]))).toEqual([]);
    expect(tableTie(t([0.5], [null]))).toEqual([]);
    expect(tableTie(t([1], [0], [0]))).toEqual([]);
  });
});
