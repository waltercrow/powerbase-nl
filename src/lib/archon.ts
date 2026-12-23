import { createHash } from "node:crypto";

/**
 * Exporta o torneio como a sequência de eventos do Archon (archon.vekn.net), a ferramenta de torneios da VEKN.
 * Cada evento segue o modelo do Archon: REGISTER, OPEN_CHECKIN, CHECK_IN, ROUND_START, SET_RESULT,
 * ROUND_FINISH, DROP, SET_DECK, SEED_FINALS, SEAT_FINALS e FINISH_TOURNAMENT.
 */
export type ArchonInput = {
  dayId: number;
  name: string;
  veknEventId: string;
  date: string;
  players: { id: number; name: string; veknId: string | null }[];
  seats: { round: number; tableNumber: number; seat: number; playerId: number; vp: number | null }[];
  finalRound: number | null;
  /** Desistências: o jogador sai do torneio depois desta rodada. */
  drops: { round: number; playerId: number }[];
  decks: Map<number, string>;
  seeds: number[];
};

type Ev = Record<string, unknown> & { type: string; uid: string };

/** Identificador estável no formato UUID, para o mesmo jogador ter o mesmo id em toda exportação. */
export function stableUid(...parts: (string | number)[]): string {
  const h = createHash("sha256").update(parts.join(":")).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`.toUpperCase();
}

export function archonEvents(t: ArchonInput): { tournament: Record<string, unknown>; events: Ev[] } {
  let n = 0;
  // O Archon nomeia os eventos em maiúsculas com sublinhado: SetResult vira SET_RESULT.
  const ev = (type: string, data: Record<string, unknown> = {}): Ev => ({ type: type.replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase(), uid: stableUid("ev", t.dayId, n++), ...data });
  const uid = (playerId: number) => stableUid("player", t.dayId, playerId);
  const inTournament = new Set(t.seats.map((s) => s.playerId));
  const events: Ev[] = [];
  for (const p of t.players.filter((p) => inTournament.has(p.id))) events.push(ev("Register", { name: p.name, vekn: p.veknId ?? "", player_uid: uid(p.id) }));
  for (const [pid, deck] of t.decks) if (inTournament.has(pid)) events.push(ev("SetDeck", { player_uid: uid(pid), round: null, deck, attribution: false }));

  const rounds = [...new Set(t.seats.map((s) => s.round))].sort((a, b) => a - b);
  const prelim = rounds.filter((r) => r !== t.finalRound);
  prelim.forEach((round, i) => {
    const seats = t.seats.filter((s) => s.round === round);
    const tables = [...new Set(seats.map((s) => s.tableNumber))].sort((a, b) => a - b);
    events.push(ev("OpenCheckin"));
    for (const s of seats) events.push(ev("CheckIn", { player_uid: uid(s.playerId) }));
    events.push(ev("RoundStart", { seating: tables.map((tn) => seats.filter((s) => s.tableNumber === tn).sort((a, b) => a.seat - b.seat).map((s) => uid(s.playerId))) }));
    for (const s of seats) if (s.vp != null) events.push(ev("SetResult", { player_uid: uid(s.playerId), round: i + 1, vps: s.vp }));
    events.push(ev("RoundFinish"));
    for (const d of t.drops.filter((d) => d.round === round)) events.push(ev("Drop", { player_uid: uid(d.playerId) }));
  });
  if (t.finalRound != null) {
    const finals = t.seats.filter((s) => s.round === t.finalRound).sort((a, b) => a.seat - b.seat);
    if (finals.length) {
      const seeds = t.seeds.filter((pid) => finals.some((f) => f.playerId === pid));
      events.push(ev("SeedFinals", { toss: {}, seeds: seeds.map(uid) }));
      events.push(ev("SeatFinals", { seating: finals.map((s) => uid(s.playerId)) }));
      // A final não tem ROUND_FINISH: no Archon, FINISH_TOURNAMENT fecha a mesa final.
      for (const s of finals) if (s.vp != null) events.push(ev("SetResult", { player_uid: uid(s.playerId), round: prelim.length + 1, vps: s.vp }));
    }
  }
  if (t.finalRound != null) events.push(ev("FinishTournament"));
  return {
    tournament: { name: t.name, vekn_id: t.veknEventId || null, start: t.date, format: "Standard", rank: "", online: false, finals_seeds: 5 },
    events,
  };
}
