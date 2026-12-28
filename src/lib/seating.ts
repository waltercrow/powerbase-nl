// Sorteio dos lugares do grupo, com o d30:
// - Na 1ª partida da noite, todos rolam o d30. O menor número senta em 1º e assim por diante até o maior, em último.
//   Empate: os empatados rolam de novo entre eles, e o menor fica na frente.
// - Da 2ª partida em diante, quem venceu a mesa anterior (GW) escolhe o lugar: os outros rolam o d30 e ficam em ordem,
//   e por último o vencedor escolhe entre quais jogadores senta.
// As mesas seguem o tamanho das regras de torneio da VEKN: de 5, e de 4 quando a conta não fecha.

export const D30 = 30;

/** Um número de 1 a 30, sorteado com o gerador seguro do navegador ou do servidor. */
export function rollD30(): number {
  const buf = new Uint32Array(1);
  // Descarta o finzinho do intervalo para todos os números terem a mesma chance.
  const limit = Math.floor(0x100000000 / D30) * D30;
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return (buf[0] % D30) + 1;
}

export type Roll = { playerId: number; rolls: number[] };

/** Ordena pelos dados: o primeiro número decide, os seguintes só desempatam. */
export function orderByRolls(list: Roll[]): Roll[] {
  return [...list].sort((a, b) => {
    for (let i = 0; i < Math.max(a.rolls.length, b.rolls.length); i++) {
      const d = (a.rolls[i] ?? 0) - (b.rolls[i] ?? 0);
      if (d) return d;
    }
    return 0;
  });
}

/** Grupos de jogadores ainda empatados (mesmos dados até aqui). */
export function ties(list: Roll[]): number[][] {
  const groups = new Map<string, number[]>();
  for (const r of list) {
    if (!r.rolls.length) continue;
    const k = r.rolls.join(",");
    groups.set(k, [...(groups.get(k) ?? []), r.playerId]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

/** Rola de novo só para os empatados, até não sobrar empate. */
export function settleTies(list: Roll[], roll: () => number = rollD30): Roll[] {
  let out = list.map((r) => ({ ...r, rolls: [...r.rolls] }));
  for (let guard = 0; guard < 20; guard++) {
    const t = ties(out);
    if (!t.length) break;
    const tied = new Set(t.flat());
    out = out.map((r) => (tied.has(r.playerId) ? { ...r, rolls: [...r.rolls, roll()] } : r));
  }
  return out;
}

/** Tamanho das mesas para n jogadores: de 5, e de 4 quando precisa. Null quando não fecha (6, 7 e 11, ou menos de 4). */
export function tableSizes(n: number): number[] | null {
  if (n < 4) return null;
  const tables = Math.ceil(n / 5);
  const fours = tables * 5 - n;
  if (fours > tables) return null;
  return Array.from({ length: tables }, (_, i) => (i < tables - fours ? 5 : 4));
}

/** Embaralha (Fisher-Yates) com o gerador seguro. */
export function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  const buf = new Uint32Array(1);
  for (let i = a.length - 1; i > 0; i--) {
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Vence a mesa quem tem mais VP, com pelo menos 2. Empate no topo: ninguém vence. */
export function tableWinner(seats: { playerId: number; vp: number | null }[]): number | null {
  const scored = seats.filter((s) => s.vp != null) as { playerId: number; vp: number }[];
  if (!scored.length) return null;
  const top = Math.max(...scored.map((s) => s.vp));
  const atTop = scored.filter((s) => s.vp === top);
  return top >= 2 && atTop.length === 1 ? atTop[0].playerId : null;
}

/**
 * Quem empatou, quando a mesa termina sem vencedor: quem ainda estava na mesa, se houve eliminação marcada,
 * ou quem dividiu o maior VP. O empate não dá GW (regra 3.7.1): cada um fica com o seu VP e divide o TP. Vazio: não foi empate.
 */
export function tableTie(seats: { playerId: number; vp: number | null; outAt?: Date | number | null }[]): number[] {
  if (!seats.length || seats.some((s) => s.vp == null) || tableWinner(seats) != null) return [];
  const top = Math.max(...seats.map((s) => s.vp ?? 0));
  if (top <= 0) return [];
  const stayed = seats.some((s) => s.outAt != null) ? seats.filter((s) => s.outAt == null && (s.vp ?? 0) > 0) : [];
  const tied = stayed.length > 1 ? stayed : seats.filter((s) => s.vp === top);
  return tied.length > 1 ? tied.map((s) => s.playerId) : [];
}

/** "Ana, Bruno e Caio". */
export const nameList = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`);

/** Confere os VP de uma mesa: meio em meio ponto, e no máximo 1 VP por jogador da mesa no total. */
export function tableVpError(vps: number[], players: number): string | null {
  if (vps.some((v) => !Number.isFinite(v) || v < 0)) return "VP inválido.";
  if (vps.some((v) => Math.round(v * 2) !== v * 2)) return "VP vai de meio em meio ponto (2,5).";
  const total = vps.reduce((a, b) => a + b, 0);
  if (total > players) return `A mesa tem ${players} jogadores, então soma no máximo ${players} VP (está somando ${String(total).replace(".", ",")}).`;
  return null;
}

/** Relógio de uma mesa: quanto já passou, em milissegundos, descontando as pausas. */
export type ClockState = { durationMin: number; startedAt: number | null; pausedAt: number | null; pausedMs: number };

export function clockElapsed(c: ClockState, now: number): number {
  if (c.startedAt == null) return 0;
  return Math.max(0, (c.pausedAt ?? now) - c.startedAt - c.pausedMs);
}

/** Tempo de jogo quando algo aconteceu (uma eliminação): o relógio pode ter parado depois disso. */
export function elapsedAt(c: ClockState, at: number): number {
  return clockElapsed({ ...c, pausedAt: c.pausedAt == null ? null : Math.min(c.pausedAt, at) }, at);
}

export function clockRemaining(c: ClockState, now: number): number {
  return c.durationMin * 60_000 - clockElapsed(c, now);
}

/** Lugar na mesa durante a partida: quem já saiu e quem levou o VP. */
export type LiveSeat = { seat: number; playerId: number; outAt: number | null; oustedBy: number | null; withdrew?: boolean };

/** O predador atual de um jogador: o primeiro antes dele, na ordem da mesa, que ainda está jogando. */
export function currentPredator(seats: LiveSeat[], playerId: number): number | null {
  const s = [...seats].sort((a, b) => a.seat - b.seat);
  const i = s.findIndex((x) => x.playerId === playerId);
  for (let k = 1; k < s.length; k++) {
    const p = s[(i - k + s.length) % s.length];
    if (p.outAt == null) return p.playerId;
  }
  return null;
}

/** A presa atual: o primeiro depois dele que ainda está jogando. */
export function currentPrey(seats: LiveSeat[], playerId: number): number | null {
  const s = [...seats].sort((a, b) => a.seat - b.seat);
  const i = s.findIndex((x) => x.playerId === playerId);
  for (let k = 1; k < s.length; k++) {
    const p = s[(i + k) % s.length];
    if (p.outAt == null) return p.playerId;
  }
  return null;
}

/** VP de cada jogador até agora: 1 por eliminação que fez. */
export function oustVps(seats: LiveSeat[]): Map<number, number> {
  const vp = new Map(seats.map((s) => [s.playerId, 0]));
  for (const s of seats) if (s.oustedBy != null && vp.has(s.oustedBy)) vp.set(s.oustedBy, (vp.get(s.oustedBy) ?? 0) + 1);
  return vp;
}

/**
 * VP final da mesa. Sobrou um só: ele ganha +1. Acabou com mais de um na mesa
 * (tempo esgotado ou encerrada antes): cada um que ainda está jogando ganha ½. Quem saiu com Withdraw ganha ½.
 */
export function finalVps(seats: LiveSeat[]): Map<number, number> {
  const vp = oustVps(seats);
  const alive = seats.filter((s) => s.outAt == null);
  const bonus = alive.length === 1 ? 1 : 0.5;
  for (const s of alive) vp.set(s.playerId, (vp.get(s.playerId) ?? 0) + bonus);
  // Withdraw (regra 3.7.2): quem sai assim leva ½ VP, e o predador não ganha nada.
  for (const s of seats) if (s.withdrew) vp.set(s.playerId, (vp.get(s.playerId) ?? 0) + 0.5);
  return vp;
}

/** TP de cada colocação numa mesa de 5. Na mesa de 4, o 3º lugar (36) fica vago: 60, 48, 24, 12. */
const TP_PLACES = [60, 48, 36, 24, 12];

/**
 * Tournament points de uma mesa (regras de torneio da VEKN, 3.7): ordena por VP;
 * quem empata divide a média dos pontos das colocações que ocupa.
 * Mesas fora do padrão: 3 jogadores ficam com 60, 48 e 36; o 6º de uma mesa de 6 fica com 0.
 */
export function tablePoints(seats: { playerId: number; vp: number | null }[]): Map<number, number> {
  const places = seats.length === 4 ? [60, 48, 24, 12] : seats.map((_, i) => TP_PLACES[i] ?? 0);
  const sorted = [...seats].sort((a, b) => (b.vp ?? 0) - (a.vp ?? 0));
  const tp = new Map<number, number>();
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && (sorted[j + 1].vp ?? 0) === (sorted[i].vp ?? 0)) j++;
    const share = places.slice(i, j + 1).reduce((a, b) => a + b, 0) / (j - i + 1);
    for (let k = i; k <= j; k++) tp.set(sorted[k].playerId, share);
    i = j + 1;
  }
  return tp;
}

/** Primeiro nome de cada jogador; quando dois da mesa têm o mesmo, entra a inicial do último sobrenome (Fernanda L.). */
export function shortNames(seats: { playerId: number; name: string }[]): Map<number, string> {
  const parts = seats.map((s) => ({ id: s.playerId, p: s.name.trim().split(/\s+/) }));
  return new Map(
    parts.map(({ id, p }) => {
      const same = parts.filter((o) => o.p[0].toLowerCase() === p[0].toLowerCase()).length > 1;
      return [id, same && p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}.` : p[0]];
    }),
  );
}
