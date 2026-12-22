/** Sede de sangue: sequências de mesas em ordem (vitórias seguidas e mesas seguidas sem ser eliminado). */
export type StreakTable = { date: string; round?: number; won: boolean; ousted: boolean };
export type Streak = { best: number; current: number };

function run(tables: StreakTable[], hit: (t: StreakTable) => boolean): Streak {
  let best = 0;
  let cur = 0;
  for (const t of tables) {
    cur = hit(t) ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return { best, current: cur };
}

export function bloodStreaks(tables: StreakTable[]) {
  const ordered = [...tables].sort((a, b) => a.date.localeCompare(b.date) || (a.round ?? 0) - (b.round ?? 0));
  return {
    wins: run(ordered, (t) => t.won),
    survived: run(ordered, (t) => !t.ousted || t.won),
  };
}

/** Conta como o jogador venceu as mesas que ganhou. */
export function winMethodCounts(tables: { won: boolean; winMethod?: string | null }[]) {
  const out = new Map<string, number>();
  for (const t of tables) if (t.won) out.set(t.winMethod ?? "", (out.get(t.winMethod ?? "") ?? 0) + 1);
  return out;
}
