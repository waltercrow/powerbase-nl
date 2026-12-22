import { tablePoints, tableWinner } from "./seating";

/** Vencedor da mesa: o campeão declarado, se houver; senão quem tem mais VP, com pelo menos 2. */
export function winnerOf(seats: { playerId: number; vp: number | null }[], championId?: number | null): number | null {
  if (championId != null && seats.some((s) => s.playerId === championId)) return championId;
  return tableWinner(seats);
}

export type TallySeat = { round: number; tableNumber: number; playerId: number; vp: number | null };
export type TallyClock = { round: number; tableNumber: number; championId: number | null; validatedAt?: Date | number | null };
export type Totals = { tables: number; vp: number; gw: number; tp: number };

/**
 * Soma as mesas encerradas de um dia por jogador (mesas, VP, GW e TP).
 * Com onlyValidated, entram só as mesas que o organizador validou (o placar oficial).
 */
export function tallyTables(seats: TallySeat[], clocks: TallyClock[], onlyValidated = false): Map<number, Totals> {
  const clockOf = new Map(clocks.map((c) => [`${c.round}-${c.tableNumber}`, c]));
  const byTable = new Map<string, TallySeat[]>();
  for (const s of seats) byTable.set(`${s.round}-${s.tableNumber}`, [...(byTable.get(`${s.round}-${s.tableNumber}`) ?? []), s]);
  const tot = new Map<number, Totals>();
  for (const [key, table] of byTable) {
    if (table.some((s) => s.vp == null)) continue; // mesa ainda sem resultado
    const clock = clockOf.get(key);
    if (onlyValidated && !clock?.validatedAt) continue;
    const winner = winnerOf(table, clock?.championId);
    const tps = tablePoints(table);
    for (const s of table) {
      const t = tot.get(s.playerId) ?? { tables: 0, vp: 0, gw: 0, tp: 0 };
      t.tp += tps.get(s.playerId) ?? 0;
      t.tables += 1;
      t.vp += s.vp ?? 0;
      if (winner === s.playerId) t.gw += 1;
      tot.set(s.playerId, t);
    }
  }
  return tot;
}
