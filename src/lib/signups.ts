import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

/** Inscritos de um torneio em ordem de chegada; quem passou do limite de vagas fica na espera. */
export async function signupsOf(gameDayId: number, limit: number | null) {
  const db = await getDb();
  const rows = await db
    .select({ playerId: schema.eventSignups.playerId, name: schema.players.name, createdAt: schema.eventSignups.createdAt, checkedInAt: schema.eventSignups.checkedInAt })
    .from(schema.eventSignups)
    .innerJoin(schema.players, eq(schema.players.id, schema.eventSignups.playerId))
    .where(eq(schema.eventSignups.gameDayId, gameDayId))
    .orderBy(asc(schema.eventSignups.createdAt));
  const cut = limit ?? rows.length;
  return { confirmed: rows.slice(0, cut), waiting: rows.slice(cut) };
}
