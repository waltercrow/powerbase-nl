import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

/** Cria um aviso no sininho de cada jogador da lista. */
export async function notify(playerIds: number[], text: string, href = "") {
  const ids = [...new Set(playerIds)];
  if (!ids.length) return;
  const db = await getDb();
  await db.insert(schema.notifications).values(ids.map((playerId) => ({ playerId, text, href })));
}

export async function notifyOrganizers(text: string, href = "") {
  const db = await getDb();
  const orgs = await db
    .select({ id: schema.players.id })
    .from(schema.players)
    .where(and(eq(schema.players.isOrganizer, true), eq(schema.players.active, true)));
  await notify(orgs.map((o) => o.id), text, href);
}

export async function notifyAllActive(text: string, href = "") {
  const db = await getDb();
  const all = await db.select({ id: schema.players.id }).from(schema.players).where(eq(schema.players.active, true));
  await notify(all.map((p) => p.id), text, href);
}
