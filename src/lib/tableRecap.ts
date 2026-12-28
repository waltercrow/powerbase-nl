import { tableTie, tableWinner, type LiveSeat } from "./seating";

export type RecapEvent =
  | { kind: "inicio"; at: number }
  | { kind: "eliminado"; at: number; playerId: number; by: number | null }
  | { kind: "withdraw"; at: number; playerId: number }
  | { kind: "fim"; at: number; winner: number | null; tied: number[] };

/**
 * Linha do tempo de uma mesa encerrada, pela hora do relógio de parede. pos vai de 0 (começo) a 100 (fim).
 * Com pausas no meio, a hora continua certa; o tempo de jogo fica só no total.
 */
export function tableRecap(seats: (LiveSeat & { vp: number | null })[], startedAt: number | null, endedAt: number): (RecapEvent & { pos: number })[] {
  const outs: RecapEvent[] = seats
    .filter((s) => s.outAt != null)
    .sort((a, b) => a.outAt! - b.outAt!)
    .map((s) => (s.withdrew ? { kind: "withdraw", at: s.outAt!, playerId: s.playerId } : { kind: "eliminado", at: s.outAt!, playerId: s.playerId, by: s.oustedBy }));
  const events: RecapEvent[] = [
    ...(startedAt != null ? [{ kind: "inicio" as const, at: startedAt }] : []),
    ...outs,
    { kind: "fim", at: endedAt, winner: tableWinner(seats), tied: tableTie(seats) },
  ];
  const from = Math.min(...events.map((e) => e.at));
  const span = Math.max(1, endedAt - from);
  return events.map((e) => ({ ...e, pos: Math.round(Math.min(1, (e.at - from) / span) * 1000) / 10 }));
}
