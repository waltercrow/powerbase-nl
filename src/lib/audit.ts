import "server-only";
import { getDb, schema } from "@/db";

/** Guarda uma linha no registro de ações. Nunca derruba a ação principal se falhar. */
export async function logAction(actorId: number | null, action: string, summary: string, gameDayId?: number | null) {
  try {
    const db = await getDb();
    await db.insert(schema.auditLog).values({ actorId, action, summary, gameDayId: gameDayId ?? null });
  } catch {
    // o registro é auxiliar
  }
}
