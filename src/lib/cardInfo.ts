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
};

type KrcgCardJson = { group?: string | number; capacity?: number; disciplines?: string[]; clans?: string[]; banned?: unknown; url?: string; pool_cost?: string | number; blood_cost?: string | number; card_text?: string; advanced?: boolean };

const baseUrl = () => (process.env.KRCG_API_URL ?? "https://api.krcg.org").replace(/\/$/, "");

async function fetchOne(id: number): Promise<CryptInfo | null> {
  try {
    const res = await fetch(`${baseUrl()}/card/${id}`, {
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 60 * 60 * 24 * 30 },
    });
    if (!res.ok) return null;
    const card = (await res.json()) as KrcgCardJson;
    return {
      group: card.group == null ? "" : String(card.group),
      capacity: typeof card.capacity === "number" ? card.capacity : null,
      disciplines: Array.isArray(card.disciplines) ? card.disciplines : [],
      clan: card.clans?.[0] ?? "",
      banned: Boolean(card.banned),
      img: typeof card.url === "string" && /^https?:\/\//.test(card.url) ? card.url : "",
      poolCost: card.pool_cost == null ? "" : String(card.pool_cost),
      bloodCost: card.blood_cost == null ? "" : String(card.blood_cost),
      text: typeof card.card_text === "string" ? card.card_text : "",
      advanced: card.advanced === true,
    };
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
    const card = (await res.json()) as KrcgCardJson & { name?: string; printed_name?: string; types?: string[] };
    const img = typeof card.url === "string" && /^https?:\/\//.test(card.url) ? card.url : "";
    if (!img) return null;
    return { name: card.name ?? name, img, kind: card.types?.join(" / ") ?? "" };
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
