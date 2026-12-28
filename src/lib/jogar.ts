import "server-only";
import { and, eq, gte, inArray, isNotNull, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { nightIso, todayIso } from "./dates";
import { tooShort } from "./openSlot";
import { photoVersions } from "./queries";

export type TableCard = {
  gameDayId: number;
  date: string;
  round: number;
  tableNumber: number;
  state: "montando" | "jogando" | "encerrada" | "validada";
  submitted: boolean;
  /** Encerrada com menos de 1 minuto de jogo: não conta. */
  short: boolean;
  players: { playerId: number; name: string; seat: number; out: boolean; photo?: number }[];
};

/** Mesas para a tela Jogar: as de hoje, as que ficaram em andamento nos últimos dias e as que aguardam validação. */
export async function loadJogar(isOrganizer: boolean) {
  const db = await getDb();
  const today = nightIso();
  const weekAgo = todayIso(new Date(Date.now() - 7 * 86400_000));
  const recentDays = await db.select().from(schema.gameDays).where(gte(schema.gameDays.date, weekAgo));
  const pendingClocks = isOrganizer
    ? await db
        .select({ gameDayId: schema.tableClocks.gameDayId })
        .from(schema.tableClocks)
        .where(and(isNotNull(schema.tableClocks.endedAt), isNull(schema.tableClocks.validatedAt)))
    : [];
  const dayIds = [...new Set([...recentDays.map((d) => d.id), ...pendingClocks.map((c) => c.gameDayId)])];
  if (!dayIds.length) return { today, todays: [], open: [], pending: [], todayDays: recentDays.filter((d) => d.date === today) };
  const [days, seats, clocks, players] = await Promise.all([
    db.select().from(schema.gameDays).where(inArray(schema.gameDays.id, dayIds)),
    db.select().from(schema.tableSeats).where(inArray(schema.tableSeats.gameDayId, dayIds)),
    db.select().from(schema.tableClocks).where(inArray(schema.tableClocks.gameDayId, dayIds)),
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players).where(eq(schema.players.active, true)),
  ]);
  const nameOf = new Map(players.map((p) => [p.id, p.name]));
  const photos = await photoVersions([...new Set(seats.map((s) => s.playerId))]);
  const dateOf = new Map(days.map((d) => [d.id, d.date]));
  const keys = new Set([...seats.map((s) => `${s.gameDayId}-${s.round}-${s.tableNumber}`), ...clocks.map((c) => `${c.gameDayId}-${c.round}-${c.tableNumber}`)]);
  const cards: TableCard[] = [...keys].map((k) => {
    const [gameDayId, round, tableNumber] = k.split("-").map(Number);
    const ts = seats.filter((s) => s.gameDayId === gameDayId && s.round === round && s.tableNumber === tableNumber).sort((a, b) => a.seat - b.seat);
    const c = clocks.find((x) => x.gameDayId === gameDayId && x.round === round && x.tableNumber === tableNumber);
    const ended = Boolean(c?.endedAt) || (ts.length > 0 && ts.every((s) => s.vp != null));
    const state: TableCard["state"] = c?.validatedAt ? "validada" : ended ? "encerrada" : c?.startedAt || ts.some((s) => s.outAt) ? "jogando" : "montando";
    return {
      gameDayId,
      date: String(dateOf.get(gameDayId) ?? ""),
      round,
      tableNumber,
      state,
      short: Boolean(c && ended && !c.validatedAt && tooShort(c)),
      submitted: Boolean(c?.submittedAt),
      players: ts.map((s) => ({ playerId: s.playerId, name: nameOf.get(s.playerId) ?? "?", seat: s.seat, out: s.outAt != null, photo: photos.get(s.playerId) })),
    };
  });
  const order = (a: TableCard, b: TableCard) => b.date.localeCompare(a.date) || a.round - b.round || a.tableNumber - b.tableNumber;
  const todays = cards.filter((c) => c.date === today).sort(order);
  const open = cards.filter((c) => c.date < today && c.date >= weekAgo && (c.state === "montando" || c.state === "jogando") && c.players.length > 0).sort(order);
  const pending = isOrganizer ? cards.filter((c) => c.state === "encerrada" && !c.short).sort(order) : [];
  return { today, todays, open, pending, todayDays: days.filter((d) => d.date === today) };
}
