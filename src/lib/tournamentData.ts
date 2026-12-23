import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { tournamentStandings } from "./tournament";

/** Carrega um torneio com a classificação calculada. Devolve null se o dia não existe ou não é torneio. */
export async function loadTournament(id: number) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, id));
  if (!day || day.kind !== "torneio") return null;
  const [seats, clocks, players, absences] = await Promise.all([
    db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, id)),
    db.select().from(schema.tableClocks).where(eq(schema.tableClocks.gameDayId, id)),
    db.select({ id: schema.players.id, name: schema.players.name, veknId: schema.players.veknId }).from(schema.players),
    db.select().from(schema.tournamentAbsences).where(eq(schema.tournamentAbsences.gameDayId, id)),
  ]);
  const people = new Map(players.map((p) => [p.id, { name: p.name, veknId: p.veknId }]));
  const champions = new Map(clocks.map((c) => [`${c.round}-${c.tableNumber}`, c.championId]));
  const standings = tournamentStandings(seats, champions, day.finalRound, (pid) => people.get(pid)?.name ?? "", { absences, seed: day.id });
  const rounds = [...new Set(seats.map((s) => s.round))].sort((a, b) => a - b);
  // Terminou: a final foi validada (ou o dia inteiro). Só então as listas de deck abrem para todos.
  const finalClocks = day.finalRound != null ? clocks.filter((c) => c.round === day.finalRound) : [];
  const finished = day.validatedAt != null || (finalClocks.length > 0 && finalClocks.every((c) => c.validatedAt != null));
  return { day, standings, people, rounds, absences, finished };
}
