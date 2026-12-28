import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { isVoidTable } from "./openSlot";
import { clockElapsed, tableTie } from "./seating";
import { tallyTables, winnerOf } from "./tally";

export type PartialTable = {
  round: number;
  tableNumber: number;
  state: "aguardando" | "jogando" | "encerrada";
  /** Encerrada e mandada para o organizador validar. */
  submitted: boolean;
  /** Validada: está no placar oficial. */
  validated: boolean;
  winnerId: number | null;
  /** Mesa sem vencedor em que estes jogadores empataram. */
  tied: number[];
  /** Aberta por engano: não começou ou teve menos de 1 minuto de jogo. */
  isVoid: boolean;
  /** Minutos de jogo; null quando o relógio não foi usado. */
  minutes: number | null;
  players: { playerId: number; name: string; seat: number; vp: number; out: boolean }[];
};
export type PartialRow = { playerId: number; name: string; tables: number; vp: number; gw: number; tp: number; ties: number };

/** Parcial do dia: situação de cada mesa e a soma das mesas já encerradas (GW, depois VP, depois TP). */
export async function loadDayPartial(gameDayId: number) {
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day) return null;
  const [seats, clocks, results, players] = await Promise.all([
    db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, gameDayId)),
    db.select().from(schema.tableClocks).where(eq(schema.tableClocks.gameDayId, gameDayId)),
    db.select().from(schema.results).where(eq(schema.results.gameDayId, gameDayId)),
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players),
  ]);
  const nameOf = new Map(players.map((p) => [p.id, p.name]));
  const keys = [...new Set([...seats, ...clocks].map((s) => `${s.round}-${s.tableNumber}`))];
  const now = Date.now();
  const tables: PartialTable[] = keys
    .map((key) => {
      const [round, tableNumber] = key.split("-").map(Number);
      const ts = seats.filter((s) => s.round === round && s.tableNumber === tableNumber).sort((a, b) => a.seat - b.seat);
      const clock = clocks.find((c) => c.round === round && c.tableNumber === tableNumber);
      const closed = ts.length > 0 && ts.every((s) => s.vp != null);
      // Mesa em andamento: 1 VP para quem eliminou a presa, até a mesa fechar.
      const liveVp = new Map<number, number>();
      for (const s of ts) if (s.oustedBy != null) liveVp.set(s.oustedBy, (liveVp.get(s.oustedBy) ?? 0) + 1);
      const state: PartialTable["state"] = closed ? "encerrada" : clock?.startedAt || ts.some((s) => s.outAt) ? "jogando" : "aguardando";
      return {
        round,
        tableNumber,
        state,
        submitted: Boolean(clock?.submittedAt),
        validated: Boolean(clock?.validatedAt),
        isVoid: isVoidTable(ts, clock, now),
        minutes: clock?.startedAt
          ? Math.floor(clockElapsed({ durationMin: 0, startedAt: clock.startedAt.getTime(), pausedAt: clock.pausedAt?.getTime() ?? null, pausedMs: clock.pausedMs }, clock.endedAt?.getTime() ?? now) / 60_000)
          : null,
        tied: closed ? tableTie(ts) : [],
        winnerId: closed ? winnerOf(ts, clock?.championId) : null,
        players: ts.map((s) => ({ playerId: s.playerId, name: nameOf.get(s.playerId) ?? "?", seat: s.seat, vp: closed ? (s.vp ?? 0) : (liveVp.get(s.playerId) ?? 0), out: s.outAt != null })),
      };
    })
    .sort((a, b) => a.round - b.round || a.tableNumber - b.tableNumber);
  // Parcial: todas as mesas encerradas, validadas ou não. Dia sem mesas: os totais lançados à mão.
  const voids = new Set(tables.filter((t) => t.isVoid).map((t) => `${t.round}-${t.tableNumber}`));
  const tally = tallyTables(seats.filter((s) => !voids.has(`${s.round}-${s.tableNumber}`)), clocks);
  const rows = tally.size ? [...tally].map(([playerId, t]) => ({ playerId, ...t })) : results;
  const standings: PartialRow[] = rows
    .map((r) => ({ playerId: r.playerId, name: nameOf.get(r.playerId) ?? "?", tables: r.tables, vp: r.vp, gw: r.gw, tp: r.tp, ties: tables.filter((t) => !t.isVoid && t.tied.includes(r.playerId)).length }))
    .sort((a, b) => b.gw - a.gw || b.vp - a.vp || b.tp - a.tp || a.name.localeCompare(b.name));
  const openTables = tables.filter((t) => t.state !== "encerrada" && !t.isVoid).length;
  return { day, tables, standings, openTables };
}
