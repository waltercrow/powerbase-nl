// Dados de vampiros (grupo, capacidade, disciplinas) vindos da API do KRCG.
// A decklist guardada tem só id, nome e quantidade; o resto vem daqui, com cache longo.

export type CryptInfo = {
  group: string;
  capacity: number | null;
  disciplines: string[];
  clan: string;
  banned: boolean;
  /** Imagem da carta no KRCG */
  img: string;
  poolCost: string;
  bloodCost: string;
  /** Texto da carta (em inglês), usado pelo simulador de partida. */
  text: string;
  /** Vampiro avançado. O nome impresso não diz isso ("Theo Bell" nas duas versões). */
  advanced: boolean;
  /** Nome que o Archon, o VDB e o Lackey entendem sem dúvida ("Theo Bell (G2 ADV)"). Vazio se o KRCG não mandou. */
  uniqueName: string;
};

type KrcgCost = { type?: string; value?: string | number } | null;
/** Aceita o formato antigo da API do KRCG e o atual (v5: "group": "G2", "clan", "text", "cost": { type, value }). */
export type KrcgCardJson = {
  name?: string;
  printed_name?: string;
  unicity_suffix?: string;
  name_variants?: { type?: string; name?: string }[];
  group?: string | number | null;
  capacity?: number | null;
  disciplines?: string[] | null;
  clans?: string[];
  clan?: string | null;
  banned?: unknown;
  url?: string;
  pool_cost?: string | number;
  blood_cost?: string | number;
  cost?: KrcgCost;
  card_text?: string;
  text?: string;
  advanced?: boolean;
  adv?: boolean;
  types?: string[];
};

/** Grupo só com o número ("G2" vira "2"); "Any" vira "ANY". */
export function cardGroup(g: unknown): string {
  if (g == null || g === "") return "";
  const s = String(g).trim();
  const m = s.match(/^G?(\d+)$/i);
  return m ? m[1] : s.toUpperCase();
}

/** Nome sem ambiguidade: "Theo Bell (G2 ADV)" em vez de "Theo Bell". Só os vampiros repetidos ganham o sufixo. */
export function uniqueCardName(card: KrcgCardJson): string {
  const lex = card.name_variants?.find((v) => v.type === "Lexicographical")?.name;
  if (lex) return lex;
  if (card.printed_name) return card.unicity_suffix ? `${card.printed_name} (${card.unicity_suffix})` : card.printed_name;
  return card.name ?? "";
}

const costOf = (card: KrcgCardJson, kind: "Pool" | "Blood") => {
  const old = kind === "Pool" ? card.pool_cost : card.blood_cost;
  if (old != null) return String(old);
  return card.cost && card.cost.type === kind && card.cost.value != null ? String(card.cost.value) : "";
};

export function parseCardInfo(card: KrcgCardJson): CryptInfo {
  return {
    group: cardGroup(card.group),
    capacity: typeof card.capacity === "number" ? card.capacity : null,
    disciplines: Array.isArray(card.disciplines) ? card.disciplines : [],
    clan: card.clan || card.clans?.[0] || "",
    banned: Boolean(card.banned),
    img: typeof card.url === "string" && /^https?:\/\//.test(card.url) ? card.url : "",
    poolCost: costOf(card, "Pool"),
    bloodCost: costOf(card, "Blood"),
    text: typeof card.text === "string" ? card.text : typeof card.card_text === "string" ? card.card_text : "",
    advanced: card.advanced === true || card.adv === true,
    uniqueName: uniqueCardName(card),
  };
}

const baseUrl = () => (process.env.KRCG_API_URL ?? "https://api.krcg.org").replace(/\/$/, "");

async function fetchOne(id: number): Promise<CryptInfo | null> {
  try {
    const res = await fetch(`${baseUrl()}/card/${id}`, {
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 60 * 60 * 24 * 30 },
    });
    if (!res.ok) return null;
    return parseCardInfo((await res.json()) as KrcgCardJson);
  } catch {
    return null;
  }
}

/** Busca os dados de cada carta (vampiro ou biblioteca; na biblioteca só "banned" importa). Se o KRCG não responder, o vampiro fica sem esses dados. */
export async function cryptInfo(ids: number[]): Promise<Map<number, CryptInfo>> {
  const unique = [...new Set(ids)];
  const found = await Promise.all(unique.map(fetchOne));
  const map = new Map<number, CryptInfo>();
  unique.forEach((id, i) => {
    const info = found[i];
    if (info) map.set(id, info);
  });
  return map;
}

export type CardHit = { name: string; img: string; kind: string };

/** Uma carta pelo nome exato, com a imagem do KRCG. */
export async function cardByName(name: string): Promise<CardHit | null> {
  try {
    const res = await fetch(`${baseUrl()}/card/${encodeURIComponent(name)}`, {
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 60 * 60 * 24 * 30 },
    });
    if (!res.ok) return null;
    const card = (await res.json()) as KrcgCardJson;
    const img = typeof card.url === "string" && /^https?:\/\//.test(card.url) ? card.url : "";
    if (!img) return null;
    return { name: uniqueCardName(card) || name, img, kind: card.types?.join(" / ") ?? "" };
  } catch {
    return null;
  }
}

/** Procura cartas pelo começo do nome (autocomplete do KRCG) e traz a imagem de cada uma. */
export async function searchCards(q: string, limit = 12): Promise<CardHit[]> {
  const text = q.trim();
  if (text.length < 2) return [];
  try {
    const res = await fetch(`${baseUrl()}/complete/${encodeURIComponent(text)}`, {
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 60 * 60 * 24 },
    });
    if (!res.ok) return [];
    const names = ((await res.json()) as unknown[]).filter((n): n is string => typeof n === "string").slice(0, limit);
    const cards = await Promise.all(names.map(cardByName));
    return cards.filter((c): c is CardHit => c != null);
  } catch {
    return [];
  }
}
