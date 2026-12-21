"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";

const DURATIONS = [60, 90, 105, 120, 150];

/**
 * Comanda o relógio de uma mesa. Quem pode: o organizador e quem está sentado nela.
 * op: start | pause | resume | reset | duration
 */
export async function tableClock(formData: FormData) {
  const player = await requirePlayer();
  const gameDayId = Number(formData.get("gameDayId"));
  const round = Number(formData.get("round"));
  const tableNumber = Number(formData.get("tableNumber"));
  const op = String(formData.get("op") ?? "");
  const db = await getDb();
  const key = and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round), eq(schema.tableSeats.tableNumber, tableNumber));
  const seats = await db.select({ playerId: schema.tableSeats.playerId }).from(schema.tableSeats).where(key);
  if (!seats.length) return;
  if (!player.isOrganizer && !seats.some((s) => s.playerId === player.id)) return;

  const where = and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, round), eq(schema.tableClocks.tableNumber, tableNumber));
  const [clock] = await db.select().from(schema.tableClocks).where(where);
  const now = new Date();
  const base = { gameDayId, round, tableNumber };

  if (op === "start" && !clock?.startedAt) {
    await db
      .insert(schema.tableClocks)
      .values({ ...base, startedAt: now, pausedAt: null, pausedMs: 0 })
      .onConflictDoUpdate({ target: [schema.tableClocks.gameDayId, schema.tableClocks.round, schema.tableClocks.tableNumber], set: { startedAt: now, pausedAt: null, pausedMs: 0 } });
  } else if (op === "pause" && clock?.startedAt && !clock.pausedAt) {
    await db.update(schema.tableClocks).set({ pausedAt: now }).where(where);
  } else if (op === "resume" && clock?.pausedAt) {
    await db.update(schema.tableClocks).set({ pausedAt: null, pausedMs: clock.pausedMs + (now.getTime() - clock.pausedAt.getTime()) }).where(where);
  } else if (op === "reset" && clock) {
    await db.update(schema.tableClocks).set({ startedAt: null, pausedAt: null, pausedMs: 0 }).where(where);
  } else if (op === "duration") {
    const min = Number(formData.get("minutes"));
    if (!DURATIONS.includes(min)) return;
    await db
      .insert(schema.tableClocks)
      .values({ ...base, durationMin: min })
      .onConflictDoUpdate({ target: [schema.tableClocks.gameDayId, schema.tableClocks.round, schema.tableClocks.tableNumber], set: { durationMin: min } });
  }
  revalidatePath(`/mesa/${gameDayId}/${round}/${tableNumber}`);
}
