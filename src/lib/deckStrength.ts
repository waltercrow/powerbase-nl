/**
 * Força do deck: uma nota estilo Elo que sobe e desce a cada mesa validada.
 * Cada mesa vira duelos entre todos os pares de jogadores: quem terminou na frente
 * (o vencedor da mesa, depois quem fez mais VP) ganha o duelo; empate em VP vale meio.
 * O ganho de cada duelo é dividido pelo número de oponentes, para uma mesa de 5 valer o mesmo que uma de 4.
 */
export const BASE_RATING = 1500;
const K = 32;

export type RatedSeat = { key: string; vp: number; won: boolean };
export type RatedTable = { date: string; round: number; tableNumber: number; seats: RatedSeat[] };
export type RatingPoint = { date: string; rating: number };

export function rateTables(tables: RatedTable[]) {
  const rating = new Map<string, number>();
  const history = new Map<string, RatingPoint[]>();
  const ordered = [...tables].sort((a, b) => a.date.localeCompare(b.date) || a.round - b.round || a.tableNumber - b.tableNumber);
  for (const t of ordered) {
    const seats = t.seats;
    if (seats.length < 2) continue;
    const delta = new Map<string, number>();
    for (const a of seats) {
      let d = 0;
      const ra = rating.get(a.key) ?? BASE_RATING;
      for (const b of seats) {
        if (a === b) continue;
        const rb = rating.get(b.key) ?? BASE_RATING;
        const expected = 1 / (1 + 10 ** ((rb - ra) / 400));
        const score = a.won !== b.won ? (a.won ? 1 : 0) : a.vp === b.vp ? 0.5 : a.vp > b.vp ? 1 : 0;
        d += (K * (score - expected)) / (seats.length - 1);
      }
      delta.set(a.key, d);
    }
    for (const s of seats) {
      const r = Math.round(((rating.get(s.key) ?? BASE_RATING) + (delta.get(s.key) ?? 0)) * 10) / 10;
      rating.set(s.key, r);
      history.set(s.key, [...(history.get(s.key) ?? []), { date: t.date, rating: r }]);
    }
  }
  return { rating, history };
}
