import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lte, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { splitDayByDeck } from "./dayDecks";
import { tooShort } from "./openSlot";
import { tableTie } from "./seating";
import type { Period } from "./period";
import type { ResultRow } from "./ranking";

/** Só os dias validados pelo organizador entram no placar oficial. Antes disso o dia é parcial. */
export const official = () => isNotNull(schema.gameDays.validatedAt);

export async function resultRowsForPeriod(period: Period): Promise<ResultRow[]> {
  const db = await getDb();
  const conds: SQL[] = [eq(schema.players.active, true), official()];
  if (period.from) conds.push(gte(schema.gameDays.date, period.from));
  if (period.to) conds.push(lte(schema.gameDays.date, period.to));
  return db
    .select({
      playerId: schema.players.id,
      playerName: schema.players.name,
      veknId: schema.players.veknId,
      tables: schema.results.tables,
      vp: schema.results.vp,
      gw: schema.results.gw,
      tp: schema.results.tp,
      deckName: schema.decks.name,
    })
    .from(schema.results)
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.results.gameDayId))
    .innerJoin(schema.players, eq(schema.players.id, schema.results.playerId))
    .leftJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
    .leftJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
    .where(and(...conds));
}

export async function availablePeriods(): Promise<{ years: string[]; months: string[] }> {
  const db = await getDb();
  const days = await db.select({ date: schema.gameDays.date }).from(schema.gameDays).orderBy(desc(schema.gameDays.date));
  const years = new Set<string>();
  const months = new Set<string>();
  for (const d of days) {
    years.add(d.date.slice(0, 4));
    months.add(d.date.slice(0, 7));
  }
  return { years: [...years], months: [...months] };
}

export async function playerHistory(playerId: number) {
  const db = await getDb();
  return db
    .select({
      resultId: schema.results.id,
      date: schema.gameDays.date,
      location: schema.gameDays.location,
      tables: schema.results.tables,
      vp: schema.results.vp,
      gw: schema.results.gw,
      tp: schema.results.tp,
      deckVersionId: schema.results.deckVersionId,
      validatedAt: schema.gameDays.validatedAt,
      deckId: schema.decks.id,
      deckName: schema.decks.name,
      deckVersion: schema.deckVersions.version,
    })
    .from(schema.results)
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.results.gameDayId))
    .leftJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
    .leftJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
    .where(eq(schema.results.playerId, playerId))
    .orderBy(desc(schema.gameDays.date));
}

export async function playerDecks(playerId: number) {
  const db = await getDb();
  const rows = await db
    .select({ deck: schema.decks, version: schema.deckVersions })
    .from(schema.decks)
    .innerJoin(schema.deckVersions, eq(schema.deckVersions.deckId, schema.decks.id))
    .where(eq(schema.decks.playerId, playerId))
    .orderBy(asc(schema.decks.name), desc(schema.deckVersions.version));
  const map = new Map<number, { deck: (typeof rows)[number]["deck"]; versions: (typeof rows)[number]["version"][] }>();
  for (const r of rows) {
    const entry = map.get(r.deck.id) ?? { deck: r.deck, versions: [] };
    entry.versions.push(r.version);
    map.set(r.deck.id, entry);
  }
  return [...map.values()];
}


/** Resumo do período para os cartões da leaderboard: dias de jogo, o último e o próximo marcado. */
export async function periodSummary(period: Period, today: string) {
  const db = await getDb();
  const conds: SQL[] = [lte(schema.gameDays.date, today)];
  if (period.from) conds.push(gte(schema.gameDays.date, period.from));
  if (period.to) conds.push(lte(schema.gameDays.date, period.to));
  const [[played], [last], [next]] = await Promise.all([
    db.select({ n: count() }).from(schema.gameDays).where(and(...conds)),
    db.select({ date: schema.gameDays.date }).from(schema.gameDays).where(and(...conds)).orderBy(desc(schema.gameDays.date)).limit(1),
    db
      .select({ date: schema.gameDays.date, location: schema.gameDays.location })
      .from(schema.gameDays)
      .where(gte(schema.gameDays.date, today))
      .orderBy(asc(schema.gameDays.date))
      .limit(1),
  ]);
  return { days: played.n, lastDate: last?.date ?? null, next: next ?? null };
}

/** Versão da foto de cada jogador que tem foto (para montar a URL com cache). */
export async function photoVersions(playerIds?: number[]): Promise<Map<number, number>> {
  const db = await getDb();
  const rows = await db
    .select({ playerId: schema.playerPhotos.playerId, updatedAt: schema.playerPhotos.updatedAt })
    .from(schema.playerPhotos)
    .where(playerIds ? inArray(schema.playerPhotos.playerId, playerIds.length ? playerIds : [-1]) : undefined);
  return new Map(rows.map((r) => [r.playerId, r.updatedAt.getTime()]));
}

/** Resultados com o deck usado, para o ranking de decks do período. Quem trocou de deck entre as mesas do dia tem uma linha por deck. */
export async function deckRowsForPeriod(period: Period) {
  const db = await getDb();
  const conds: SQL[] = [eq(schema.players.active, true), official()];
  if (period.from) conds.push(gte(schema.gameDays.date, period.from));
  if (period.to) conds.push(lte(schema.gameDays.date, period.to));
  const rows = await db
    .select({
      gameDayId: schema.results.gameDayId,
      date: schema.gameDays.date,
      deckId: schema.decks.id,
      deckName: schema.decks.name,
      archetype: schema.decks.archetype,
      playerId: schema.players.id,
      playerName: schema.players.name,
      tables: schema.results.tables,
      vp: schema.results.vp,
      gw: schema.results.gw,
    })
    .from(schema.results)
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.results.gameDayId))
    .innerJoin(schema.players, eq(schema.players.id, schema.results.playerId))
    .innerJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
    .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
    .where(and(...conds));
  const dayIds = [...new Set(rows.map((r) => r.gameDayId))];
  if (!dayIds.length) return [];
  const [seats, clocks] = await Promise.all([
    db
      .select({ gameDayId: schema.tableSeats.gameDayId, round: schema.tableSeats.round, tableNumber: schema.tableSeats.tableNumber, playerId: schema.tableSeats.playerId, vp: schema.tableSeats.vp, deckId: schema.decks.id, deckName: schema.decks.name, archetype: schema.decks.archetype })
      .from(schema.tableSeats)
      .leftJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.tableSeats.deckVersionId))
      .leftJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(inArray(schema.tableSeats.gameDayId, dayIds)),
    db.select().from(schema.tableClocks).where(inArray(schema.tableClocks.gameDayId, dayIds)),
  ]);
  return splitDayByDeck(rows, seats, clocks).map((r) => {
    const base = rows.find((x) => x.gameDayId === r.gameDayId && x.playerId === r.playerId)!;
    const deck = r.deckId === base.deckId ? base : seats.find((s) => s.deckId === r.deckId);
    return { ...base, ...r, deckName: deck?.deckName ?? base.deckName, archetype: deck ? deck.archetype : base.archetype };
  });
}

/** Dias em que o jogador tem resultado lançado mas ainda não informou o deck. */
export async function missingDeckCount(playerId: number): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(schema.results)
    .where(and(eq(schema.results.playerId, playerId), isNull(schema.results.deckVersionId)));
  return row.n;
}

/** Todos os resultados com a data do dia de jogo, para a evolução e as conquistas do perfil. */
export async function datedResultRows(): Promise<(ResultRow & { date: string })[]> {
  const db = await getDb();
  return db
    .select({
      date: schema.gameDays.date,
      playerId: schema.players.id,
      playerName: schema.players.name,
      veknId: schema.players.veknId,
      tables: schema.results.tables,
      vp: schema.results.vp,
      gw: schema.results.gw,
      tp: schema.results.tp,
      deckName: schema.decks.name,
    })
    .from(schema.results)
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.results.gameDayId))
    .innerJoin(schema.players, eq(schema.players.id, schema.results.playerId))
    .leftJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
    .leftJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
    .where(and(eq(schema.players.active, true), official()))
    .orderBy(asc(schema.gameDays.date));
}

/** Datas dos dias de jogo que já aconteceram, em ordem. */
export async function pastGameDayDates(today: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select({ date: schema.gameDays.date }).from(schema.gameDays).where(lte(schema.gameDays.date, today)).orderBy(asc(schema.gameDays.date));
  return rows.map((r) => r.date);
}

/** Data de uma entrega: a escolhida pelo organizador, ou a do dia de jogo. */
const awardDate = sql<string | null>`coalesce(${schema.playerAwards.date}, ${schema.gameDays.date})::text`;

/** Conquistas entregues pelo organizador a um jogador, com a data do dia de jogo. */
export async function playerAwardRows(playerId: number) {
  const db = await getDb();
  return db
    .select({ award: schema.playerAwards.award, note: schema.playerAwards.note, date: awardDate, createdAt: schema.playerAwards.createdAt })
    .from(schema.playerAwards)
    .leftJoin(schema.gameDays, eq(schema.gameDays.id, schema.playerAwards.gameDayId))
    .where(eq(schema.playerAwards.playerId, playerId))
    .orderBy(asc(schema.playerAwards.createdAt));
}

/** Todas as conquistas e destaques entregues, com jogador e data do dia de jogo. */
export async function allAwardRows() {
  const db = await getDb();
  return db
    .select({
      id: schema.playerAwards.id,
      award: schema.playerAwards.award,
      note: schema.playerAwards.note,
      playerId: schema.players.id,
      playerName: schema.players.name,
      date: awardDate,
    })
    .from(schema.playerAwards)
    .innerJoin(schema.players, eq(schema.players.id, schema.playerAwards.playerId))
    .leftJoin(schema.gameDays, eq(schema.gameDays.id, schema.playerAwards.gameDayId))
    .where(eq(schema.players.active, true))
    .orderBy(asc(awardDate), asc(schema.playerAwards.createdAt));
}

/** Pedidos de troca de deck, com jogador, data do dia e nomes dos decks. */
export async function deckChangeRequestRows(opts: { playerId?: number; status?: string } = {}) {
  const db = await getDb();
  const conds: SQL[] = [];
  if (opts.playerId) conds.push(eq(schema.deckChangeRequests.playerId, opts.playerId));
  if (opts.status) conds.push(eq(schema.deckChangeRequests.status, opts.status));
  const rows = await db
    .select({ req: schema.deckChangeRequests, playerName: schema.players.name, date: schema.gameDays.date })
    .from(schema.deckChangeRequests)
    .innerJoin(schema.players, eq(schema.players.id, schema.deckChangeRequests.playerId))
    .innerJoin(schema.results, eq(schema.results.id, schema.deckChangeRequests.resultId))
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.results.gameDayId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(schema.deckChangeRequests.createdAt));
  const ids = [...new Set(rows.flatMap((r) => [r.req.fromVersionId, r.req.toVersionId]).filter((v): v is number => v != null))];
  const names = new Map<number, string>();
  if (ids.length) {
    const vs = await db
      .select({ id: schema.deckVersions.id, version: schema.deckVersions.version, name: schema.decks.name })
      .from(schema.deckVersions)
      .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(inArray(schema.deckVersions.id, ids));
    for (const v of vs) names.set(v.id, `${v.name} · v${v.version}`);
  }
  return rows.map((r) => ({ ...r, fromName: r.req.fromVersionId ? names.get(r.req.fromVersionId) ?? "—" : "Nenhum", toName: names.get(r.req.toVersionId) ?? "—" }));
}

/** Quantos pedidos de troca de deck esperam o organizador. */
export async function pendingDeckChangeCount(): Promise<number> {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.deckChangeRequests).where(eq(schema.deckChangeRequests.status, "pendente"));
  return n;
}

/** Mesas encerradas que ainda não entraram no placar, por dia de jogo (o mais recente primeiro). Mesa com menos de 1 minuto não conta. */
export async function unpublishedTables(): Promise<{ gameDayId: number; date: string; tables: number }[]> {
  const db = await getDb();
  const rows = await db
    .select({ gameDayId: schema.gameDays.id, date: schema.gameDays.date, clock: schema.tableClocks })
    .from(schema.tableClocks)
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.tableClocks.gameDayId))
    .where(and(isNotNull(schema.tableClocks.endedAt), isNull(schema.tableClocks.validatedAt)))
    .orderBy(desc(schema.gameDays.date));
  const out = new Map<number, { gameDayId: number; date: string; tables: number }>();
  for (const { gameDayId, date, clock } of rows) {
    if (tooShort(clock)) continue;
    out.set(gameDayId, { gameDayId, date, tables: (out.get(gameDayId)?.tables ?? 0) + 1 });
  }
  return [...out.values()];
}

/** Quantas mesas do placar cada jogador empatou no período. */
export async function tiesForPeriod(period: Period): Promise<Map<number, number>> {
  const db = await getDb();
  const conds: SQL[] = [official(), isNotNull(schema.tableClocks.validatedAt)];
  if (period.from) conds.push(gte(schema.gameDays.date, period.from));
  if (period.to) conds.push(lte(schema.gameDays.date, period.to));
  const s = schema.tableSeats;
  const c = schema.tableClocks;
  const rows = await db
    .select({ gameDayId: s.gameDayId, round: s.round, tableNumber: s.tableNumber, playerId: s.playerId, vp: s.vp, outAt: s.outAt })
    .from(s)
    .innerJoin(c, and(eq(c.gameDayId, s.gameDayId), eq(c.round, s.round), eq(c.tableNumber, s.tableNumber)))
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, s.gameDayId))
    .where(and(...conds));
  const tables = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = `${r.gameDayId}-${r.round}-${r.tableNumber}`;
    tables.set(key, [...(tables.get(key) ?? []), r]);
  }
  const out = new Map<number, number>();
  for (const t of tables.values()) for (const id of tableTie(t)) out.set(id, (out.get(id) ?? 0) + 1);
  return out;
}
