import { describe, expect, it } from "vitest";
import { isVoidTable, nextSlot } from "../openSlot";
import { nightIso } from "../dates";

const T = 1_800_000_000_000;
const seat = (round: number, tableNumber: number, playerId: number, vp: number | null = null) => ({ round, tableNumber, playerId, vp, outAt: null });
const clock = (round: number, tableNumber: number, start: number | null, end: number | null) => ({
  round, tableNumber, startedAt: start == null ? null : new Date(T + start), endedAt: end == null ? null : new Date(T + end), pausedAt: end == null ? null : new Date(T + end), pausedMs: 0,
});

describe("nextSlot", () => {
  it("primeira mesa do dia", () => expect(nextSlot([], [], [1])).toEqual({ round: 1, tableNumber: 1 }));
  it("mesa ao mesmo tempo, com outros jogadores", () => expect(nextSlot([seat(1, 1, 1)], [clock(1, 1, 0, null)], [5])).toEqual({ round: 1, tableNumber: 2 }));
  it("mesa encerrada começa a partida seguinte", () => expect(nextSlot([seat(1, 1, 1, 2)], [clock(1, 1, 0, 90_000)], [5])).toEqual({ round: 2, tableNumber: 1 }));
  it("os mesmos jogadores vão para a partida seguinte mesmo com outra mesa parada", () =>
    expect(nextSlot([seat(1, 1, 1, 2), seat(1, 2, 9)], [clock(1, 1, 0, 90_000), clock(1, 2, 0, null)], [1])).toEqual({ round: 2, tableNumber: 1 }));
});

describe("isVoidTable", () => {
  it("vazia, sem começar ou com menos de 1 minuto não conta", () => {
    expect(isVoidTable([], clock(1, 1, null, null))).toBe(true);
    expect(isVoidTable([seat(1, 1, 1)], clock(1, 1, null, null))).toBe(true);
    expect(isVoidTable([seat(1, 1, 1, 0.5)], clock(1, 1, 0, 59_000))).toBe(true);
  });
  it("mesa jogada, em jogo há mais de 1 minuto ou lançada à mão conta", () => {
    expect(isVoidTable([seat(1, 1, 1, 2)], clock(1, 1, 0, 60_000))).toBe(false);
    expect(isVoidTable([seat(1, 1, 1)], clock(1, 1, 0, null), T + 70_000)).toBe(false);
    expect(isVoidTable([seat(1, 1, 1, 2)], clock(1, 1, null, 5_000))).toBe(false);
  });
  it("mesa já validada nunca é descartada", () => expect(isVoidTable([seat(1, 1, 1, 2)], { ...clock(1, 1, 0, 5_000), validatedAt: new Date(T) })).toBe(false));
});

describe("nightIso", () => {
  it("mesa depois da meia-noite ainda é da noite anterior, até as 6h", () => {
    expect(nightIso(new Date("2026-12-28T03:30:00Z"))).toBe("2026-12-27");
    expect(nightIso(new Date("2026-12-28T09:00:00Z"))).toBe("2026-12-28");
  });
});
