import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

const baseUrl = () => (process.env.KRCG_API_URL ?? "https://api.krcg.org").replace(/\/$/, "");

export type Ruling = { text: string; refs: { label: string; url: string }[] };
export type GrimoireCard = { name: string; img: string; types: string[]; text: string; clans: string[]; disciplines: string[]; capacity: number | null; rulings: Ruling[] };

const httpsUrl = (u: unknown) => (typeof u === "string" && /^https:\/\//.test(u) ? u : "");

/**
 * Rulings oficiais da carta. O KRCG já entregou em dois formatos: uma lista de objetos
 * ({ text, references: [{ text, url }] }) e, antes, { text: [...], links: { "[LSJ ...]": url } }.
 */
export function parseRulings(raw: unknown): Ruling[] {
  if (Array.isArray(raw)) {
    return raw
      .map((r) => {
        const o = (r ?? {}) as { text?: unknown; references?: unknown };
        const refs = Array.isArray(o.references)
          ? o.references.map((x) => ({ label: String((x as { text?: unknown; label?: unknown }).text ?? (x as { label?: unknown }).label ?? ""), url: httpsUrl((x as { url?: unknown }).url) })).filter((x) => x.label)
          : [];
        return { text: typeof o.text === "string" ? o.text : "", refs };
      })
      .filter((r) => r.text);
  }
  if (raw && typeof raw === "object") {
    const o = raw as { text?: unknown; links?: unknown };
    const links = o.links && typeof o.links === "object" ? (o.links as Record<string, unknown>) : {};
    const texts = Array.isArray(o.text) ? o.text.filter((t): t is string => typeof t === "string") : [];
    return texts.map((text) => ({ text, refs: Object.keys(links).filter((k) => text.includes(k)).map((k) => ({ label: k, url: httpsUrl(links[k]) })) }));
  }
  return [];
}

/** Os dados de uma carta no KRCG pelo nome. */
export async function grimoireCard(name: string): Promise<GrimoireCard | null> {
  try {
    const res = await fetch(`${baseUrl()}/card/${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(4000), next: { revalidate: 60 * 60 * 24 * 30 } });
    if (!res.ok) return null;
    const c = (await res.json()) as { name?: string; url?: string; types?: string[]; card_text?: string; clans?: string[]; disciplines?: string[]; capacity?: number; rulings?: unknown };
    return {
      name: c.name ?? name,
      img: typeof c.url === "string" && /^https?:\/\//.test(c.url) ? c.url : "",
      types: Array.isArray(c.types) ? c.types : [],
      text: typeof c.card_text === "string" ? c.card_text : "",
      clans: Array.isArray(c.clans) ? c.clans : [],
      disciplines: Array.isArray(c.disciplines) ? c.disciplines : [],
      capacity: typeof c.capacity === "number" ? c.capacity : null,
      rulings: parseRulings(c.rulings),
    };
  } catch {
    return null;
  }
}

/** Nomes de cartas que começam com o texto (autocomplete do KRCG). */
export async function completeNames(q: string): Promise<string[]> {
  if (q.trim().length < 2) return [];
  try {
    const res = await fetch(`${baseUrl()}/complete/${encodeURIComponent(q.trim())}`, { signal: AbortSignal.timeout(4000), next: { revalidate: 60 * 60 * 24 } });
    if (!res.ok) return [];
    return ((await res.json()) as unknown[]).filter((n): n is string => typeof n === "string").slice(0, 20);
  } catch {
    return [];
  }
}

/** O playgroup e a carta: quem tem sobrando, quem procura e quais decks usam. */
export async function cardInGroup(name: string) {
  const db = await getDb();
  const lower = name.toLowerCase();
  const [trades, requests, decks, versions] = await Promise.all([
    db
      .select({ playerId: schema.trades.playerId, kind: schema.trades.kind, cardName: schema.trades.cardName, count: schema.trades.count, playerName: schema.players.name })
      .from(schema.trades)
      .innerJoin(schema.players, eq(schema.players.id, schema.trades.playerId))
      .where(eq(schema.players.active, true)),
    db
      .select({ id: schema.cardRequests.id, playerId: schema.cardRequests.playerId, cardName: schema.cardRequests.cardName, count: schema.cardRequests.count, playerName: schema.players.name })
      .from(schema.cardRequests)
      .innerJoin(schema.players, eq(schema.players.id, schema.cardRequests.playerId))
      .where(and(eq(schema.cardRequests.status, "aberto"), eq(schema.players.active, true))),
    db
      .select({ id: schema.decks.id, name: schema.decks.name, isPrivate: schema.decks.isPrivate, playerId: schema.players.id, playerName: schema.players.name })
      .from(schema.decks)
      .innerJoin(schema.players, eq(schema.players.id, schema.decks.playerId))
      .where(eq(schema.players.active, true)),
    db.select({ id: schema.deckVersions.id, deckId: schema.deckVersions.deckId, cards: schema.deckVersions.cards }).from(schema.deckVersions).orderBy(desc(schema.deckVersions.version)),
  ]);
  const latest = new Map<number, (typeof versions)[number]>();
  for (const v of versions) if (!latest.has(v.deckId)) latest.set(v.deckId, v);
  const using = decks
    .map((d) => {
      const v = latest.get(d.id);
      const copies = v?.cards.filter((c) => c.name.toLowerCase() === lower).reduce((n, c) => n + c.count, 0) ?? 0;
      return { ...d, versionId: v?.id ?? null, copies };
    })
    .filter((d) => d.copies > 0)
    .sort((a, b) => b.copies - a.copies);
  return {
    have: trades.filter((t) => t.kind === "tenho" && t.cardName.toLowerCase() === lower),
    want: [...trades.filter((t) => t.kind === "procuro" && t.cardName.toLowerCase() === lower), ...requests.filter((r) => r.cardName.toLowerCase() === lower)],
    using,
  };
}
