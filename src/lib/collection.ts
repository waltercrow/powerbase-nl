/** Lê uma lista colada ("2x Govern the Unaligned", "3 Dominate"...) e soma as cópias de cada carta. */
export function parseCardList(text: string, max = 2000): Map<string, number> {
  const out = new Map<string, number>();
  for (const raw of text.split(/\r?\n/).slice(0, max)) {
    const line = raw.replace(/\t/g, " ").trim();
    const m = line.match(/^(\d{1,3})\s*x?\s+(.+)$/i);
    if (!m) continue;
    const name = m[2].replace(/\s+/g, " ").trim().slice(0, 120);
    const n = Math.min(Number(m[1]), 999);
    if (!name || !n) continue;
    out.set(name, Math.min((out.get(name) ?? 0) + n, 999));
  }
  return out;
}

const key = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** O que falta para montar o deck: cópias do deck menos as da coleção, carta a carta (sem diferenciar acentos). */
export function missingCards(deck: { name: string; count: number }[], have: Map<string, number>): { name: string; need: number }[] {
  const owned = new Map<string, number>();
  for (const [name, n] of have) owned.set(key(name), (owned.get(key(name)) ?? 0) + n);
  return deck
    .map((c) => ({ name: c.name, need: c.count - (owned.get(key(c.name)) ?? 0) }))
    .filter((c) => c.need > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const cardKey = key;
