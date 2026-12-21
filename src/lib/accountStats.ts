// Números da Minha conta: perto de conquistar, resumo do mês e rival.
import { achievements, type DatedRow } from "@/lib/profile";
import { computeStandings } from "@/lib/ranking";

export type Near = { name: string; how: string; have: number; need: number; unit: string };

/** Conquistas automáticas que ainda faltam, com quanto falta. */
export function nearAchievements(all: DatedRow[], playerId: number): Near[] {
  const mine = all.filter((r) => r.playerId === playerId);
  const got = new Map(achievements(all, playerId).map((a) => [a.key, a.earnedOn]));
  const out: Near[] = [];
  const tables = mine.reduce((n, r) => n + r.tables, 0);
  const decks = new Set(mine.map((r) => r.deckName).filter(Boolean)).size;
  const bestDay = Math.max(0, ...mine.map((r) => r.gw));
  if (!got.get("veterano")) out.push({ name: "Ancião", how: "Jogar 50 mesas", have: tables, need: 50, unit: "mesas" });
  if (!got.get("arsenal")) out.push({ name: "Arsenal", how: "Jogar com 3 decks diferentes", have: decks, need: 3, unit: "decks" });
  if (!got.get("primeiro")) out.push({ name: "Primeiro sangue", how: "Fazer o primeiro GW", have: 0, need: 1, unit: "GW" });
  if (!got.get("banquete")) out.push({ name: "Banquete", how: "Fazer 3 GW num mesmo dia", have: bestDay, need: 3, unit: "GW no melhor dia" });
  return out.sort((a, b) => b.have / b.need - a.have / a.need);
}

export type MonthSummary = { days: number; gw: number; vp: number; tables: number; position: number | null; players: number };

function monthOf(all: DatedRow[], playerId: number, month: string): MonthSummary {
  const rows = all.filter((r) => r.date.startsWith(month));
  const mine = rows.filter((r) => r.playerId === playerId);
  const st = computeStandings(rows);
  return {
    days: mine.length,
    gw: mine.reduce((n, r) => n + r.gw, 0),
    vp: mine.reduce((n, r) => n + r.vp, 0),
    tables: mine.reduce((n, r) => n + r.tables, 0),
    position: st.find((s) => s.playerId === playerId)?.position ?? null,
    players: st.length,
  };
}

/** Mês atual (ou o último com jogo) comparado ao anterior. */
export function monthSummary(all: DatedRow[], playerId: number, today: string) {
  const months = [...new Set(all.filter((r) => r.date <= today).map((r) => r.date.slice(0, 7)))].sort();
  const current = months[months.length - 1];
  if (!current) return null;
  const [y, m] = current.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  return { month: current, now: monthOf(all, playerId, current), before: monthOf(all, playerId, prev) };
}

export type Seat = { gameDayId: number; round: number; tableNumber: number; playerId: number; vp: number | null };
export type Rival = {
  playerId: number;
  playerName: string;
  position: number;
  gw: number;
  myPosition: number;
  myGw: number;
  together: number;
  ahead: number;
  scored: number;
};

/** O rival é o jogador mais perto de você na classificação da temporada; com as mesas registradas, conta os confrontos. */
export function rival(season: DatedRow[], playerId: number, seats: Seat[]): Rival | null {
  const st = computeStandings(season);
  const i = st.findIndex((s) => s.playerId === playerId);
  if (i < 0 || st.length < 2) return null;
  const me = st[i];
  const candidates = [st[i - 1], st[i + 1]].filter(Boolean);
  const other = candidates.sort((a, b) => Math.abs(a.gw - me.gw) - Math.abs(b.gw - me.gw) || Math.abs(a.vp - me.vp) - Math.abs(b.vp - me.vp))[0];
  const key = (s: Seat) => `${s.gameDayId}-${s.round}-${s.tableNumber}`;
  const mine = new Map(seats.filter((s) => s.playerId === playerId).map((s) => [key(s), s]));
  let together = 0;
  let ahead = 0;
  let scored = 0;
  for (const s of seats) {
    if (s.playerId !== other.playerId) continue;
    const m = mine.get(key(s));
    if (!m) continue;
    together += 1;
    if (m.vp != null && s.vp != null) {
      scored += 1;
      if (m.vp > s.vp) ahead += 1;
    }
  }
  return { playerId: other.playerId, playerName: other.playerName, position: other.position, gw: other.gw, myPosition: me.position, myGw: me.gw, together, ahead, scored };
}
