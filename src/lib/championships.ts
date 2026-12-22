import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { datedResultRows } from "@/lib/queries";
import { computeStandings, type Standing } from "@/lib/ranking";
import { loadTournament } from "@/lib/tournamentData";

export type Championship = typeof schema.championships.$inferSelect;

export const KINDS: Record<string, { label: string; hint: string }> = {
  pontos: { label: "Pontos corridos", hint: "Vale o ano inteiro: todos os jogos somam" },
  torneio: { label: "Torneio", hint: "Um torneio grande num mês do ano" },
  anual: { label: "Campeonato anual", hint: "O evento grande do ano, com troféu" },
};

export async function championshipsOf(year: number): Promise<Championship[]> {
  const db = await getDb();
  return db
    .select()
    .from(schema.championships)
    .where(eq(schema.championships.year, year))
    .orderBy(asc(schema.championships.sortOrder), asc(schema.championships.id));
}

export async function championshipYears(): Promise<number[]> {
  const db = await getDb();
  const rows = await db.selectDistinct({ year: schema.championships.year }).from(schema.championships);
  return rows.map((r) => r.year).sort();
}

/** Campeonato ligado a um dia de jogo (para mostrar os espólios na página do torneio). */
export async function championshipOfDay(gameDayId: number): Promise<Championship | null> {
  const db = await getDb();
  const [c] = await db.select().from(schema.championships).where(eq(schema.championships.gameDayId, gameDayId));
  return c ?? null;
}

export type ChampionshipView = Championship & {
  day: { id: number; date: string; kind: string } | null;
  /** Campeão, quando o evento já tem resultado. */
  winner: { playerId: number; name: string } | null;
  /** Pontos corridos: os primeiros do placar do ano até agora. */
  top: Standing[];
  players: number;
};

/** Monta a temporada com o resultado de cada evento já jogado. */
export async function seasonView(year: number): Promise<ChampionshipView[]> {
  const db = await getDb();
  const [list, rows, days] = await Promise.all([championshipsOf(year), datedResultRows(), db.select().from(schema.gameDays)]);
  const yearRows = rows.filter((r) => r.date.startsWith(String(year)));
  const out: ChampionshipView[] = [];
  for (const c of list) {
    const d = c.gameDayId ? days.find((x) => x.id === c.gameDayId) : undefined;
    const day = d ? { id: d.id, date: d.date, kind: d.kind } : null;
    let winner: ChampionshipView["winner"] = null;
    let top: Standing[] = [];
    let players = 0;
    if (c.kind === "pontos") {
      top = computeStandings(yearRows).slice(0, 5);
      players = new Set(yearRows.map((r) => r.playerId)).size;
    } else if (day) {
      if (day.kind === "torneio") {
        const t = await loadTournament(day.id);
        const w = t?.standings.find((s) => s.winner);
        if (w) winner = { playerId: w.playerId, name: t!.people.get(w.playerId)?.name ?? "?" };
        players = t?.standings.length ?? 0;
      } else {
        const st = computeStandings(yearRows.filter((r) => r.date === day.date));
        if (st[0]) winner = { playerId: st[0].playerId, name: st[0].playerName };
        players = st.length;
      }
    }
    out.push({ ...c, day, winner, top, players });
  }
  return out;
}
