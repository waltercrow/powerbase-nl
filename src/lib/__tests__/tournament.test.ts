import { describe, expect, it } from "vitest";
import { tournamentCsv, tournamentStandings, topSeeds, type TSeat } from "../tournament";

const t = (round: number, tableNumber: number, vps: [number, number | null][]): TSeat[] =>
  vps.map(([playerId, vp], i) => ({ round, tableNumber, seat: i + 1, playerId, vp }));

describe("tournamentStandings", () => {
  const seats = [
    ...t(1, 1, [[1, 3], [2, 1], [3, 1], [4, 0], [5, 0]]),
    ...t(2, 1, [[2, 2], [1, 1], [5, 1], [3, 1], [4, 0]]),
    ...t(3, 1, [[1, 1], [2, 1], [3, 3], [4, 0], [5, 0]]),
  ];
  it("ordena as preliminares por GW, VP e TP", () => {
    const st = tournamentStandings(seats, new Map(), null);
    expect(st.map((s) => s.playerId)).toEqual([1, 3, 2, 5, 4]);
    expect(st[0]).toMatchObject({ gw: 1, vp: 5, rank: 1, seed: 1 });
    expect(st[0].tp).toBeGreaterThan(0);
  });
  it("a final não soma e o vencedor da final fica em 1º", () => {
    const withFinal = [...seats, ...t(4, 1, [[4, 0], [5, 3], [1, 1], [2, 1], [3, 0]])];
    const st = tournamentStandings(withFinal, new Map(), 4);
    expect(st[0]).toMatchObject({ playerId: 5, winner: true, finalVp: 3 });
    expect(st[1].playerId).toBe(1); // 1 VP na final e melhor semente
    const p1 = st.find((s) => s.playerId === 1)!;
    expect(p1.vp).toBe(5);
    expect(p1.rounds).toBe(3);
  });
  it("empate na final vai para a melhor semente", () => {
    const withFinal = [...seats, ...t(4, 1, [[1, 2], [2, 2], [3, 1], [4, 0], [5, 0]])];
    const st = tournamentStandings(withFinal, new Map(), 4);
    expect(st[0]).toMatchObject({ playerId: 1, winner: true });
  });
  it("topSeeds pega os primeiros", () => {
    expect(topSeeds(tournamentStandings(seats, new Map(), null), 2)).toEqual([1, 3]);
  });
  it("gera CSV com cabeçalho e rodadas", () => {
    const st = tournamentStandings(seats, new Map(), null);
    const csv = tournamentCsv(
      { name: "Torneio, NL", veknEventId: "123", date: "2026-12-21", location: "Loja", rounds: 3, finalRound: null },
      st,
      new Map([1, 2, 3, 4, 5].map((id) => [id, { name: `P${id}`, veknId: `100${id}` }])),
    );
    expect(csv).toContain('Evento,"Torneio, NL"');
    expect(csv).toContain("R3 VP");
    expect(csv.split("\n").find((l) => l.startsWith("1,P1,1001"))).toBeTruthy();
  });
});
