import "server-only";
import { and, desc, eq, like, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { AuditRow } from "@/components/AuditList";

export async function auditRows(opts: { gameDayId?: number; actorId?: number; kind?: string; limit?: number } = {}): Promise<AuditRow[]> {
  const db = await getDb();
  const conds: SQL[] = [];
  if (opts.gameDayId) conds.push(eq(schema.auditLog.gameDayId, opts.gameDayId));
  if (opts.actorId) conds.push(eq(schema.auditLog.actorId, opts.actorId));
  if (opts.kind) conds.push(like(schema.auditLog.action, `${opts.kind}.%`));
  return db
    .select({
      id: schema.auditLog.id,
      at: schema.auditLog.at,
      actorName: schema.players.name,
      summary: schema.auditLog.summary,
      dayDate: schema.gameDays.date,
      gameDayId: schema.auditLog.gameDayId,
    })
    .from(schema.auditLog)
    .leftJoin(schema.players, eq(schema.players.id, schema.auditLog.actorId))
    .leftJoin(schema.gameDays, eq(schema.gameDays.id, schema.auditLog.gameDayId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(schema.auditLog.at), desc(schema.auditLog.id))
    .limit(opts.limit ?? 200);
}
