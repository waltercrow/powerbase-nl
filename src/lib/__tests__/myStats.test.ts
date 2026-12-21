import { describe, expect, it } from "vitest";
import { computeMyStats, type MyDay, type MyTable } from "../myStats";

const day = (id: number, deckId: number, tables: number, gw: number, vp: number): MyDay => ({ gameDayId: id, date: `2027-01-${String(id).padStart(2, "0")}`, tables, vp, gw, tp: 0, deckId, deckName: deckId === 1 ? "Wall" : "Rush", archetype: null });
const table = (id: number, deckId: number, won: boolean, vp: number, seat: number, opp: string, extra: Partial<MyTable> = {}): MyTable => ({
  gameDayId: id, date: "2027-01-01", seat, size: 5, vp, won, minutesAlive: null, ousted: !won, oustedBy: null, ousts: [], deckId, deckName: deckId === 1 ? "Wall" : "Rush", opponents: [{ playerId: 9, archetype: opp }, { playerId: 8, archetype: opp }], ...extra,
});

describe("computeMyStats", () => {
  const days = [day(1, 1, 3, 2, 6), day(2, 1, 2, 1, 4), day(3, 2, 3, 0, 1), day(4, 2, 2, 0, 0)];
  const tables = [
    table(1, 1, true, 3, 1, "Stealth Bleed"), table(1, 1, true, 3, 1, "Stealth Bleed"), table(1, 1, false, 0, 1, "Stealth Bleed"),
    table(3, 2, false, 0, 4, "Wall", { oustedBy: 7, minutesAlive: 20 }), table(3, 2, false, 1, 4, "Wall", { oustedBy: 7, minutesAlive: 30 }), table(3, 2, false, 0, 4, "Wall", { oustedBy: 6, minutesAlive: 25, ousts: [9] }),
  ];
  const s = computeMyStats(days, tables, (id) => `P${id}`);

  it("soma os dias como o leaderboard", () => {
    expect(s.total.tables).toBe(10);
    expect(s.total.gw).toBe(3);
    expect(s.decks[0]).toMatchObject({ label: "Wall", tables: 5, winRate: 0.6 });
  });
  it("cruza com os arquétipos dos oponentes, uma vez por mesa", () => {
    const wall = s.versus.find((v) => v.label === "Wall")!;
    expect(wall.tables).toBe(3);
    expect(wall.winRate).toBe(0);
  });
  it("aponta o que funciona e o que trava", () => {
    const text = s.insights.map((i) => `${i.kind}:${i.text}`).join("\n");
    expect(text).toMatch(/ok:Wall está funcionando/);
    expect(text).toMatch(/warn:Rush está travando/);
    expect(text).toMatch(/warn:Contra Wall você vence 0%/);
    expect(text).toMatch(/warn:P7 já te eliminou 2 vezes/);
    expect(text).toMatch(/warn:Com Rush você costuma sair em 25 min/);
    expect(s.prey[0]).toMatchObject({ playerId: 9, n: 1 });
  });
});
