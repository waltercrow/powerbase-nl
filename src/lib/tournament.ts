import { tablePoints, tableWinner } from "./seating";

/** Um lugar de mesa de um torneio, com o VP lançado (ou ainda sem). */
export type TSeat = { round: number; tableNumber: number; seat: number; playerId: number; vp: number | null };

export type TRoundLine = { round: number; tableNumber: number; seat: number; vp: number | null; tp: number; gw: boolean; absent?: "ausente" | "desistiu" };

/** Ausência numa rodada: atraso de 15 minutos ou desistência. Vale como derrota (regras 3.1.4 e 3.3). */
export type TAbsence = { round: number; playerId: number; kind: string };

/** Número sorteado e fixo de cada jogador no torneio: desempata de forma imparcial e sempre igual (regra 3.1). */
export function drawTiebreak(seed: number, playerId: number): number {
  let h = (seed * 2654435761) ^ (playerId * 2246822519);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export type TStanding = {
  playerId: number;
  rounds: number;
  gw: number;
  vp: number;
  tp: number;
  /** Lugar na classificação das rodadas preliminares (1 = primeiro). */
  seed: number;
  /** Lugar final do torneio: vencedor da final, depois os finalistas, depois o resto. */
  rank: number;
  finalist: boolean;
  finalVp: number | null;
  winner: boolean;
  lines: TRoundLine[];
};

const key = (s: { round: number; tableNumber: number }) => `${s.round}-${s.tableNumber}`;

// GW só pela conta de VP (regra 3.7.1): o destaque escolhido não conta.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function winnerOfTable(table: TSeat[], _championId: number | null | undefined) {
  return tableWinner(table);
}

/**
 * Classificação de um torneio pelas regras da VEKN.
 * Rodadas preliminares: GW, depois VP, depois TP; empate total por sorteio (um número fixo por jogador e torneio).
 * A final (finalRound) não soma nos totais: o vencedor da final é o 1º, os outros finalistas vêm pelo VP da final
 * e depois pela classificação das preliminares, e o resto segue a ordem das preliminares.
 */
export function tournamentStandings(
  seats: TSeat[],
  champions: Map<string, number | null>,
  finalRound: number | null,
  nameOf: (id: number) => string = String,
  opts: { absences?: TAbsence[]; seed?: number } = {},
): TStanding[] {
  const tables = new Map<string, TSeat[]>();
  for (const s of seats) tables.set(key(s), [...(tables.get(key(s)) ?? []), s]);

  const by = new Map<number, TStanding>();
  const get = (playerId: number) => {
    let st = by.get(playerId);
    if (!st) {
      st = { playerId, rounds: 0, gw: 0, vp: 0, tp: 0, seed: 0, rank: 0, finalist: false, finalVp: null, winner: false, lines: [] };
      by.set(playerId, st);
    }
    return st;
  };

  let finalTable: TSeat[] | null = null;
  const counted = new Set<string>();
  for (const [k, table] of tables) {
    const done = table.every((s) => s.vp != null);
    const winner = done ? winnerOfTable(table, champions.get(k)) : null;
    const tps = done ? tablePoints(table) : new Map<number, number>();
    const isFinal = finalRound != null && table[0].round === finalRound;
    if (isFinal) finalTable = table;
    for (const s of table) {
      const st = get(s.playerId);
      const tp = tps.get(s.playerId) ?? 0;
      st.lines.push({ round: s.round, tableNumber: s.tableNumber, seat: s.seat, vp: s.vp, tp, gw: winner === s.playerId });
      if (isFinal) {
        st.finalist = true;
        st.finalVp = s.vp;
        continue;
      }
      if (!done) continue;
      counted.add(`${s.playerId}:${s.round}`);
      st.rounds += 1;
      st.vp += s.vp ?? 0;
      st.tp += tp;
      if (winner === s.playerId) st.gw += 1;
    }
  }
  // Ausência ou desistência: a rodada conta como jogada, com 0 VP, 0 TP e sem GW.
  for (const a of opts.absences ?? []) {
    if (finalRound != null && a.round === finalRound) continue;
    const st = get(a.playerId);
    const kind = a.kind === "desistiu" ? "desistiu" : "ausente";
    const had = st.lines.find((l) => l.round === a.round);
    if (had) {
      // Estava sentado mas não jogou: a rodada vira derrota.
      if (counted.has(`${a.playerId}:${a.round}`)) {
        st.vp -= had.vp ?? 0;
        st.tp -= had.tp;
        if (had.gw) st.gw -= 1;
      } else st.rounds += 1;
      Object.assign(had, { vp: 0, tp: 0, gw: false, absent: kind });
      continue;
    }
    st.lines.push({ round: a.round, tableNumber: 0, seat: 0, vp: 0, tp: 0, gw: false, absent: kind });
    st.rounds += 1;
  }
  for (const st of by.values()) st.lines.sort((a, b) => a.round - b.round);

  // Empate total: sorteio imparcial (regra 3.1). Sem semente, vale a ordem do nome.
  const tie = (a: TStanding, b: TStanding) =>
    opts.seed != null ? drawTiebreak(opts.seed, a.playerId) - drawTiebreak(opts.seed, b.playerId) || a.playerId - b.playerId : nameOf(a.playerId).localeCompare(nameOf(b.playerId));
  const prelim = [...by.values()].sort((a, b) => b.gw - a.gw || b.vp - a.vp || b.tp - a.tp || tie(a, b));
  prelim.forEach((st, i) => (st.seed = i + 1));

  let finalWinner: number | null = null;
  if (finalTable && finalTable.every((s) => s.vp != null)) {
    const ft: TSeat[] = finalTable;
    finalWinner = winnerOfTable(ft, champions.get(key(ft[0])));
    // Na final, empate no topo vai para quem tinha a melhor classificação nas preliminares.
    if (finalWinner == null) {
      const top = Math.max(...ft.map((s) => s.vp ?? 0));
      const atTop = ft.filter((s) => s.vp === top).map((s) => by.get(s.playerId)!);
      if (atTop.length) finalWinner = atTop.sort((a, b) => a.seed - b.seed)[0].playerId;
    }
  }
  if (finalWinner != null) by.get(finalWinner)!.winner = true;

  const finalists = prelim
    .filter((s) => s.finalist)
    .sort((a, b) => Number(b.winner) - Number(a.winner) || (b.finalVp ?? 0) - (a.finalVp ?? 0) || a.seed - b.seed);
  const rest = prelim.filter((s) => !s.finalist);
  return [...finalists, ...rest].map((st, i) => ({ ...st, rank: i + 1 }));
}

/** Os N primeiros das preliminares, na ordem da classificação (para montar a final). */
export function topSeeds(standings: TStanding[], n = 5): number[] {
  return [...standings].sort((a, b) => a.seed - b.seed).slice(0, n).map((s) => s.playerId);
}

const csvCell = (v: string | number | null | undefined) => {
  const s = v == null ? "" : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const num = (v: number | null | undefined) => (v == null ? "" : String(v));

/** Relatório do torneio em CSV, com cabeçalho do evento e uma linha por jogador. */
export function tournamentCsv(
  event: { name: string; veknEventId: string; date: string; location: string; rounds: number; finalRound: number | null },
  standings: TStanding[],
  players: Map<number, { name: string; veknId: string | null }>,
): string {
  const prelimRounds = [...new Set(standings.flatMap((s) => s.lines.map((l) => l.round)))].filter((r) => r !== event.finalRound).sort((a, b) => a - b);
  const winner = standings.find((s) => s.winner);
  const head = [
    ["Evento", event.name],
    ["ID do evento VEKN", event.veknEventId],
    ["Data", event.date],
    ["Local", event.location],
    ["Rodadas preliminares", String(prelimRounds.length)],
    ["Final", event.finalRound != null ? `rodada ${event.finalRound}` : "não jogada"],
    ["Jogadores", String(standings.length)],
    ["Vencedor", winner ? `${players.get(winner.playerId)?.name ?? ""} (${players.get(winner.playerId)?.veknId ?? "sem VEKN ID"})` : ""],
  ];
  const cols = [
    "Lugar", "Nome", "VEKN ID", "GW", "VP", "TP", "Classificação nas preliminares", "Finalista", "VP na final",
    ...prelimRounds.flatMap((r) => [`R${r} mesa`, `R${r} lugar`, `R${r} VP`]),
  ];
  const rows = standings.map((s) => {
    const p = players.get(s.playerId);
    return [
      s.rank, p?.name ?? "?", p?.veknId ?? "", s.gw, num(s.vp), num(s.tp), s.seed, s.finalist ? "sim" : "", num(s.finalVp),
      ...prelimRounds.flatMap((r) => {
        const l = s.lines.find((x) => x.round === r);
        return l?.absent ? ["derrota", l.absent, 0] : l ? [l.tableNumber, l.seat, num(l.vp)] : ["", "", ""];
      }),
    ];
  });
  return [...head.map((r) => r.map(csvCell).join(",")), "", cols.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n") + "\n";
}
