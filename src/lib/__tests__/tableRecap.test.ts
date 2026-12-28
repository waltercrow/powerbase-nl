import { describe, expect, it } from "vitest";
import { tableRecap } from "../tableRecap";

const s = (playerId: number, vp: number, outAt: number | null = null, oustedBy: number | null = null, withdrew = false) => ({ seat: playerId, playerId, vp, outAt, oustedBy, withdrew });

describe("tableRecap", () => {
  it("põe as saídas na ordem e termina com o vencedor", () => {
    const r = tableRecap([s(1, 3), s(2, 0, 150, 1), s(3, 0.5, 125, null, true), s(4, 0, 200, 1)], 100, 200);
    expect(r.map((e) => [e.kind, e.pos])).toEqual([["inicio", 0], ["withdraw", 25], ["eliminado", 50], ["eliminado", 100], ["fim", 100]]);
    expect(r.at(-1)).toMatchObject({ winner: 1 });
  });
  it("sem 2 VP ninguém vence, e funciona sem o relógio", () => {
    const r = tableRecap([s(1, 0.5), s(2, 0.5)], null, 200);
    expect(r).toEqual([{ kind: "fim", at: 200, winner: null, tied: [1, 2], pos: 0 }]);
  });
});
