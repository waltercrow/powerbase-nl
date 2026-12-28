import { clockElapsed } from "./seating";

type Seat = { round: number; tableNumber: number; playerId: number; vp: number | null; outAt?: Date | null };
type Clock = { round: number; tableNumber: number; startedAt: Date | null; endedAt: Date | null; pausedAt: Date | null; pausedMs: number; validatedAt?: Date | null };

/** Mesa com menos tempo de jogo que isto foi aberta por engano: não conta. */
export const MIN_PLAY_MS = 60_000;

const same = (a: { round: number; tableNumber: number }, b: { round: number; tableNumber: number }) => a.round === b.round && a.tableNumber === b.tableNumber;

/** Mesa que ainda não começou: sem relógio, sem eliminação e sem VP. */
export function notStarted(seats: Seat[], clock: Clock | undefined): boolean {
  return !clock?.startedAt && !clock?.endedAt && seats.every((s) => s.vp == null && !s.outAt);
}

/** O relógio começou, mas a mesa teve menos de um minuto de jogo. */
export function tooShort(clock: Clock, now = Date.now()): boolean {
  if (!clock.startedAt) return false;
  const c = { durationMin: 0, startedAt: clock.startedAt.getTime(), pausedAt: clock.pausedAt?.getTime() ?? null, pausedMs: clock.pausedMs };
  return clockElapsed(c, clock.endedAt?.getTime() ?? now) < MIN_PLAY_MS;
}

/** Aberta por engano: vazia, sem começar, ou parada com menos de um minuto de jogo. VP lançado à mão, sem relógio, vale. */
export function isVoidTable(seats: Seat[], clock: Clock | undefined, now = Date.now()): boolean {
  if (clock?.validatedAt) return false;
  if (!seats.length || notStarted(seats, clock)) return true;
  return clock != null && tooShort(clock, now);
}

/**
 * Onde entra a próxima mesa do dia. Mesa ao mesmo tempo que as outras fica na mesma partida;
 * se as mesas já acabaram, ou se alguém escolhido já jogou nesta partida, começa a partida seguinte.
 */
export function nextSlot(seats: Seat[], clocks: Clock[], picked: number[]): { round: number; tableNumber: number } {
  const all = [...seats, ...clocks];
  if (!all.length) return { round: 1, tableNumber: 1 };
  const last = Math.max(...all.map((x) => x.round));
  const inLast = all.filter((x) => x.round === last);
  const done = inLast.every((x) => clocks.some((c) => same(c, x) && c.endedAt));
  const again = seats.some((s) => s.round === last && picked.includes(s.playerId));
  if (done || again) return { round: last + 1, tableNumber: 1 };
  return { round: last, tableNumber: Math.max(...inLast.map((x) => x.tableNumber)) + 1 };
}
