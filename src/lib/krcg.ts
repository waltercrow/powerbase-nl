// Importação de decklists pela API do KRCG (https://api.krcg.org/docs).
// Aceita link do VDB, Amaranth ou VTES Decks, ou a lista colada em texto.

export type DeckCard = {
  id: number;
  name: string;
  count: number;
  kind: "Crypt" | "Library";
  types: string[];
};

export type ImportedDeck = {
  name: string;
  author: string;
  source: DeckSource;
  sourceUrl: string | null;
  cards: DeckCard[];
};

export type DeckSource = "vdb" | "amaranth" | "vtesdecks" | "texto";

type KrcgCard = {
  id: number;
  printed_name?: string;
  unicity_suffix?: string;
  name?: string;
  count: number;
  kind: string;
  types?: string[];
};

type KrcgDeck = { name?: string; author?: string; cards?: KrcgCard[] };

export class DeckImportError extends Error {}

export function detectSource(input: string): { source: DeckSource; url: string | null } {
  const text = input.trim();
  if (!/^https?:\/\//i.test(text) || /\s/.test(text)) return { source: "texto", url: null };
  let host: string;
  try {
    host = new URL(text).hostname.toLowerCase();
  } catch {
    return { source: "texto", url: null };
  }
  if (host === "vdb.im" || host.endsWith(".vdb.im")) return { source: "vdb", url: text };
  if (host.includes("amaranth")) return { source: "amaranth", url: text };
  if (host === "vtesdecks.com" || host.endsWith(".vtesdecks.com")) return { source: "vtesdecks", url: text };
  throw new DeckImportError(
    "Link não reconhecido. Use um link do VDB, Amaranth ou VTES Decks, ou cole a lista em texto.",
  );
}

export function normalizeKrcgDeck(raw: KrcgDeck): { name: string; author: string; cards: DeckCard[] } {
  const cards: DeckCard[] = (raw.cards ?? []).map((c) => ({
    id: Number(c.id),
    // Vampiros com o mesmo nome impresso (Theo Bell base, avançado, G6) levam o sufixo do KRCG,
    // senão o Archon, o VDB e o Lackey pegam a versão errada.
    name: c.printed_name ? (c.unicity_suffix ? `${c.printed_name} (${c.unicity_suffix})` : c.printed_name) : (c.name ?? String(c.id)),
    count: Number(c.count),
    kind: c.kind === "Crypt" ? "Crypt" : "Library",
    types: c.types ?? [],
  }));
  if (cards.length === 0) throw new DeckImportError("Nenhuma carta reconhecida nessa lista.");
  return { name: (raw.name ?? "").trim(), author: (raw.author ?? "").trim(), cards };
}

export function deckCounts(cards: DeckCard[]) {
  let crypt = 0;
  let library = 0;
  for (const c of cards) {
    if (c.kind === "Crypt") crypt += c.count;
    else library += c.count;
  }
  return { crypt, library };
}

/** Avisos de construção (não impedem o cadastro). */
export function deckWarnings(cards: DeckCard[]): string[] {
  const { crypt, library } = deckCounts(cards);
  const warnings: string[] = [];
  if (crypt < 12) warnings.push(`Cripta com ${crypt} cartas (mínimo 12).`);
  if (library < 60 || library > 90) warnings.push(`Biblioteca com ${library} cartas (de 60 a 90).`);
  return warnings;
}

/** Identificador estável do conteúdo do deck, para saber se uma reimportação mudou algo. */
export function deckHash(cards: DeckCard[]): string {
  return cards
    .map((c) => `${c.id}x${c.count}`)
    .sort()
    .join(",");
}

export async function importDeck(
  input: string,
  opts: { baseUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<ImportedDeck> {
  const text = input.trim();
  if (!text) throw new DeckImportError("Cole um link ou a lista do deck.");
  const baseUrl = (opts.baseUrl ?? process.env.KRCG_API_URL ?? "https://api.krcg.org").replace(/\/$/, "");
  const doFetch = opts.fetchImpl ?? fetch;
  const { source, url } = detectSource(text);

  const request: RequestInit =
    source === "texto"
      ? { method: "POST", headers: { "Content-Type": "text/plain" }, body: text }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) };
  const endpoint = source === "texto" ? "/convert/json" : `/${source}`;

  let res: Response;
  try {
    res = await doFetch(`${baseUrl}${endpoint}`, { ...request, signal: AbortSignal.timeout(15000) });
  } catch {
    throw new DeckImportError("Não consegui falar com o KRCG agora. Tente de novo em instantes.");
  }
  if (res.status === 404 || res.status === 400 || res.status === 422) {
    throw new DeckImportError(
      source === "texto"
        ? "O KRCG não reconheceu essa lista. Confira o formato (TWD, Lackey, JOL ou texto)."
        : "O KRCG não encontrou o deck nesse link. Confira se o deck está público.",
    );
  }
  if (!res.ok) throw new DeckImportError(`O KRCG respondeu com erro ${res.status}.`);

  const deck = normalizeKrcgDeck((await res.json()) as KrcgDeck);
  return { ...deck, source, sourceUrl: url };
}
