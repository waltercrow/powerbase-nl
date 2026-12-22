import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";

/**
 * Até quando uma versão de deck vale para o dia sem aprovação do organizador:
 * a hora em que começou a primeira mesa do jogador no dia; sem relógio (dia lançado à mão), o fim do dia.
 */
export async function deckCutoff(gameDayId: number, playerId: number): Promise<Date> {
  const db = await getDb();
  const [day] = await db.select({ date: schema.gameDays.date }).from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  const seats = await db
    .select({ round: schema.tableSeats.round, tableNumber: schema.tableSeats.tableNumber })
    .from(schema.tableSeats)
    .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.playerId, playerId)));
  const clocks = seats.length ? await db.select().from(schema.tableClocks).where(eq(schema.tableClocks.gameDayId, gameDayId)) : [];
  const starts = clocks
    .filter((c) => c.startedAt && seats.some((s) => s.round === c.round && s.tableNumber === c.tableNumber))
    .map((c) => c.startedAt!.getTime());
  if (starts.length) return new Date(Math.min(...starts));
  return new Date(`${day?.date ?? "2100-01-01"}T23:59:59-03:00`);
}

/** A versão já existia antes da mesa começar? */
export async function versionBefore(versionId: number, cutoff: Date): Promise<boolean> {
  const db = await getDb();
  const [v] = await db.select({ at: schema.deckVersions.importedAt }).from(schema.deckVersions).where(eq(schema.deckVersions.id, versionId));
  return Boolean(v && v.at.getTime() <= cutoff.getTime());
}

/** Passa o deck declarado na mesa para o resultado do dia de quem ainda não tem deck. */
export async function applyDeclaredDecks(gameDayId: number) {
  const db = await getDb();
  const declared = await db
    .select({ playerId: schema.tableSeats.playerId, round: schema.tableSeats.round, versionId: schema.tableSeats.deckVersionId })
    .from(schema.tableSeats)
    .where(eq(schema.tableSeats.gameDayId, gameDayId));
  const first = new Map<number, number>();
  for (const d of declared.filter((x) => x.versionId).sort((a, b) => a.round - b.round)) if (!first.has(d.playerId)) first.set(d.playerId, d.versionId!);
  if (!first.size) return;
  const open = await db
    .select({ id: schema.results.id, playerId: schema.results.playerId })
    .from(schema.results)
    .where(and(eq(schema.results.gameDayId, gameDayId), isNull(schema.results.deckVersionId), inArray(schema.results.playerId, [...first.keys()])));
  for (const r of open) await db.update(schema.results).set({ deckVersionId: first.get(r.playerId)! }).where(eq(schema.results.id, r.id));
}
