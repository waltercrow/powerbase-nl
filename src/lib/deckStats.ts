// Números de um deck nos dias de jogo, diferença entre versões e checagem de legalidade.
import type { DeckCard } from "@/lib/krcg";
import type { CryptInfo } from "@/lib/cardInfo";

export type DeckPlay = { date: string; tables: number; vp: number; gw: number; deckVersionId: number | null };

export type DeckPerf = {
  days: number;
  tables: number;
  gw: number;
  vp: number;
  /** VP por mesa */
  avgVp: number;
  /** GW por mesa, de 0 a 1 */
  winRate: number;
  best: DeckPlay | null;
};

export function deckPerf(plays: DeckPlay[]): DeckPerf {
  const tables = plays.reduce((n, p) => n + p.tables, 0);
  const gw = plays.reduce((n, p) => n + p.gw, 0);
  const vp = plays.reduce((n, p) => n + p.vp, 0);
  const best = plays.reduce<DeckPlay | null>(
    (b, p) => (!b || p.gw > b.gw || (p.gw === b.gw && p.vp > b.vp) ? p : b),
    null,
  );
  return { days: plays.length, tables, gw, vp, avgVp: tables ? vp / tables : 0, winRate: tables ? gw / tables : 0, best };
}

export type CardChange = { name: string; kind: DeckCard["kind"]; delta: number };

/** O que mudou de `older` para `newer`: cartas que entraram (+) e saíram (−). */
export function deckDiff(older: DeckCard[], newer: DeckCard[]): CardChange[] {
  const count = (cards: DeckCard[]) => {
    const m = new Map<number, DeckCard & { n: number }>();
    for (const c of cards) m.set(c.id, { ...c, n: (m.get(c.id)?.n ?? 0) + c.count });
    return m;
  };
  const a = count(older);
  const b = count(newer);
  const changes: CardChange[] = [];
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const card = b.get(id) ?? a.get(id)!;
    const delta = (b.get(id)?.n ?? 0) - (a.get(id)?.n ?? 0);
    if (delta !== 0) changes.push({ name: card.name, kind: card.kind, delta });
  }
  return changes.sort((x, y) => (x.kind === y.kind ? y.delta - x.delta || x.name.localeCompare(y.name) : x.kind === "Crypt" ? -1 : 1));
}

export type Issue = { level: "erro" | "aviso"; text: string };

/** Regras de construção do VTES: cripta com 12+ cartas, biblioteca de 60 a 90, grupos vizinhos e nada banido. */
export function deckLegality(cards: DeckCard[], info: Map<number, CryptInfo>): Issue[] {
  const issues: Issue[] = [];
  const crypt = cards.filter((c) => c.kind === "Crypt");
  const cryptCount = crypt.reduce((n, c) => n + c.count, 0);
  const libCount = cards.filter((c) => c.kind === "Library").reduce((n, c) => n + c.count, 0);

  if (cryptCount < 12) issues.push({ level: "erro", text: `A cripta tem ${cryptCount} cartas. O mínimo é 12.` });
  if (libCount < 60) issues.push({ level: "erro", text: `A biblioteca tem ${libCount} cartas. O mínimo é 60.` });
  if (libCount > 90) issues.push({ level: "erro", text: `A biblioteca tem ${libCount} cartas. O máximo é 90.` });

  const groups = [...new Set(crypt.map((c) => Number(info.get(c.id)?.group)).filter((g) => Number.isInteger(g) && g > 0))].sort((x, y) => x - y);
  if (groups.length > 0 && groups[groups.length - 1] - groups[0] > 1) {
    issues.push({ level: "erro", text: `A cripta mistura os grupos ${groups.join(", ")}. Só pode ter dois grupos vizinhos, como 4 e 5.` });
  }

  const banned = cards.filter((c) => info.get(c.id)?.banned).map((c) => c.name);
  if (banned.length) issues.push({ level: "erro", text: `Carta banida: ${banned.join(", ")}.` });

  const unknown = cards.filter((c) => !info.has(c.id)).length;
  if (unknown > 0) issues.push({ level: "aviso", text: "Não deu para conferir grupos e cartas banidas agora: a base de cartas não respondeu." });
  return issues;
}

const choose = (n: number, k: number) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
};

export type DeckNumbers = {
  avgCapacity: number | null;
  /** Chance de ter ao menos um vampiro com a disciplina entre os 4 da cripta inicial. */
  openWith: { discipline: string; copies: number; chance: number }[];
  poolCost: number;
  bloodCost: number;
  masters: number;
  libraryCount: number;
};

export function deckNumbers(cards: DeckCard[], info: Map<number, CryptInfo>): DeckNumbers {
  const crypt = cards.filter((c) => c.kind === "Crypt");
  const library = cards.filter((c) => c.kind === "Library");
  const n = crypt.reduce((s, c) => s + c.count, 0);

  const withCap = crypt.filter((c) => info.get(c.id)?.capacity != null);
  const capCopies = withCap.reduce((s, c) => s + c.count, 0);
  const avgCapacity = capCopies ? withCap.reduce((s, c) => s + c.count * info.get(c.id)!.capacity!, 0) / capCopies : null;

  const copies = new Map<string, number>();
  for (const c of crypt) {
    for (const d of new Set((info.get(c.id)?.disciplines ?? []).map((d) => d.toLowerCase()))) {
      copies.set(d, (copies.get(d) ?? 0) + c.count);
    }
  }
  const draw = Math.min(4, n);
  const openWith = [...copies.entries()]
    .map(([d, k]) => ({ discipline: d.toUpperCase(), copies: k, chance: n ? 1 - choose(n - k, draw) / choose(n, draw) : 0 }))
    .sort((a, b) => b.chance - a.chance || a.discipline.localeCompare(b.discipline))
    .slice(0, 6);

  const cost = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : 0);
  return {
    avgCapacity,
    openWith,
    poolCost: library.reduce((s, c) => s + c.count * cost(info.get(c.id)?.poolCost), 0),
    bloodCost: library.reduce((s, c) => s + c.count * cost(info.get(c.id)?.bloodCost), 0),
    masters: library.filter((c) => c.types.includes("Master")).reduce((s, c) => s + c.count, 0),
    libraryCount: library.reduce((s, c) => s + c.count, 0),
  };
}

/**
 * Lista em texto no formato que Lackey, JOL, VDB e o Archon da VEKN importam.
 * Com os dados do KRCG (info), os vampiros de nome repetido saem como "1x Theo Bell (G2 ADV)  7  :2":
 * o leitor do Archon ignora o que está entre parênteses e acha a versão pela capacidade e pelo grupo no fim.
 */
export function deckText(name: string, cards: DeckCard[], info?: Map<number, CryptInfo>): string {
  const crypt = cards.filter((c) => c.kind === "Crypt").sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const library = cards.filter((c) => c.kind === "Library");
  const byType = new Map<string, DeckCard[]>();
  for (const c of library) {
    const t = c.types.join("/") || "Other";
    byType.set(t, [...(byType.get(t) ?? []), c]);
  }
  const sum = (l: DeckCard[]) => l.reduce((s, c) => s + c.count, 0);
  const cryptLine = (c: DeckCard) => {
    const i = info?.get(c.id);
    const unique = i?.uniqueName && /\)$/.test(i.uniqueName) ? i.uniqueName : null;
    if (!unique) return `${c.count}x ${c.name}`;
    const tail = i!.capacity != null && /^\d+$/.test(i!.group) ? `  ${i!.capacity}  :${i!.group}` : "";
    return `${c.count}x ${unique}${tail}`;
  };
  const lines = [`Deck Name: ${name}`, "", `Crypt (${sum(crypt)} cards)`, ...crypt.map(cryptLine), "", `Library (${sum(library)} cards)`];
  for (const [t, list] of byType) {
    lines.push(`${t} (${sum(list)})`, ...list.sort((a, b) => a.name.localeCompare(b.name)).map((c) => `${c.count}x ${c.name}`), "");
  }
  return lines.join("\n").trim() + "\n";
}

export const ARCHETYPES = [
  "Stealth Bleed",
  "Bleed",
  "Vote",
  "Wall",
  "Rush",
  "Toolbox",
  "Combo",
  "Ally",
  "Breed",
  "Swarm",
  "Gun",
  "Outro",
];

/** Deck no formato do LackeyCCG: biblioteca, depois "Crypt:", uma carta por linha com a quantidade e um tab. */
export function lackeyText(cards: DeckCard[]): string {
  const line = (c: DeckCard) => `${c.count}\t${c.name}`;
  const byName = (a: DeckCard, b: DeckCard) => a.name.localeCompare(b.name);
  const library = cards.filter((c) => c.kind === "Library").sort(byName).map(line);
  const crypt = cards.filter((c) => c.kind === "Crypt").sort(byName).map(line);
  return [...library, "Crypt:", ...crypt].join("\n") + "\n";
}
