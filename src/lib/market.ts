// Market Square: o ponto de encontro do playgroup (nome da location de VTES).

export const MARKET_NAME = "Market Square";

export type MetaRow = { archetype: string; tables: number; gw: number; share: number; winRate: number };

/** Meta do playgroup: quanto cada arquétipo foi jogado (em mesas) e quantas mesas venceu. */
export function playgroupMeta(rows: { archetype: string | null; tables: number; gw: number }[], top = 5): MetaRow[] {
  const by = new Map<string, { tables: number; gw: number }>();
  for (const r of rows) {
    const a = r.archetype?.trim();
    if (!a || r.tables <= 0) continue;
    const cur = by.get(a) ?? { tables: 0, gw: 0 };
    cur.tables += r.tables;
    cur.gw += r.gw;
    by.set(a, cur);
  }
  const total = [...by.values()].reduce((s, v) => s + v.tables, 0);
  return [...by.entries()]
    .map(([archetype, v]) => ({ archetype, tables: v.tables, gw: v.gw, share: total ? v.tables / total : 0, winRate: v.tables ? v.gw / v.tables : 0 }))
    .sort((a, b) => b.tables - a.tables || b.gw - a.gw)
    .slice(0, top);
}

/** "há 2 h", "ontem", "há 3 dias". */
export function timeAgo(when: Date, now = new Date()): string {
  const min = Math.max(0, Math.round((now.getTime() - when.getTime()) / 60000));
  if (min < 60) return min <= 1 ? "agora" : `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}
