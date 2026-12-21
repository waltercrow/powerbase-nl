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
};

type KrcgCardJson = { group?: string | number; capacity?: number; disciplines?: string[]; clans?: string[]; banned?: unknown; url?: string; pool_cost?: string | number; blood_cost?: string | number };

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
