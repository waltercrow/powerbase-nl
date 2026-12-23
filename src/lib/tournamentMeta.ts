import type { DeckCard } from "./krcg";

export type TDeck = { playerId: number; deckId: number; versionId: number; name: string; archetype: string | null; isPrivate: boolean; cards: DeckCard[] };
export type MetaCount = { label: string; decks: number };

/** Clã principal do deck: o que tem mais cópias na cripta. */
export function mainClan(cards: DeckCard[], clanOf: (id: number) => string): string {
  const by = new Map<string, number>();
  for (const c of cards) {
    if (c.kind !== "Crypt") continue;
    const clan = clanOf(c.id);
    if (clan) by.set(clan, (by.get(clan) ?? 0) + c.count);
  }
  return [...by.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "";
}

const tally = (labels: string[]): MetaCount[] => {
  const by = new Map<string, number>();
  for (const l of labels) if (l) by.set(l, (by.get(l) ?? 0) + 1);
  return [...by.entries()].map(([label, decks]) => ({ label, decks })).sort((a, b) => b.decks - a.decks || a.label.localeCompare(b.label));
};

/** Relatório de meta do torneio: clãs, arquétipos e as cartas de biblioteca que mais decks usaram. */
export function tournamentMeta(decks: TDeck[], clanOf: (id: number) => string, topCards = 10) {
  return {
    clans: tally(decks.map((d) => mainClan(d.cards, clanOf))),
    archetypes: tally(decks.map((d) => d.archetype ?? "")),
    cards: tally(decks.flatMap((d) => [...new Set(d.cards.filter((c) => c.kind === "Library").map((c) => c.name))])).slice(0, topCards),
  };
}
