import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

/** Configurações gerais do playgroup, com o valor padrão de cada uma. */
export const SETTINGS = {
  /** Sorteio de lugares na mesa (d30 e embaralhar). Desligado, as mesas são montadas à mão e o sorteio some das telas. */
  seatingDraw: { default: "0" },
  /** Pontos entram no placar assim que a mesa encerra. Desligado, cada mesa espera a validação do organizador. Torneio sempre espera. */
  autoPublish: { default: "1" },
  /** Bloco da retrospectiva aberto aos jogadores (fotos, diário de caçada, votação e cápsula do tempo). Desligado, só o organizador vê e usa. */
  retroPlayers: { default: "0" },
} as const;
export type SettingKey = keyof typeof SETTINGS;

export async function getSettings(): Promise<Record<SettingKey, string>> {
  const db = await getDb();
  const rows = await db.select().from(schema.appSettings);
  const out = Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, v.default])) as Record<SettingKey, string>;
  for (const r of rows) if (r.key in SETTINGS) out[r.key as SettingKey] = r.value;
  return out;
}

export async function seatingDrawOn(): Promise<boolean> {
  return (await getSettings()).seatingDraw === "1";
}

export async function autoPublishOn(): Promise<boolean> {
  return (await getSettings()).autoPublish === "1";
}

/** Se o jogador pode ver e mandar coisas para o bloco da retrospectiva. */
export async function retroContribOpen(me: { isOrganizer: boolean } | null): Promise<boolean> {
  if (!me) return false;
  return me.isOrganizer || (await getSettings()).retroPlayers === "1";
}

/** Galeria da noite: quem jogou naquele dia sobe fotos a qualquer momento; os outros, quando o bloco da retrospectiva abre. */
export async function dayGalleryOpen(me: { id: number; isOrganizer: boolean } | null, gameDayId: number): Promise<boolean> {
  if (!me) return false;
  if (await retroContribOpen(me)) return true;
  const db = await getDb();
  const [seat] = await db
    .select({ id: schema.tableSeats.id })
    .from(schema.tableSeats)
    .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.playerId, me.id)))
    .limit(1);
  if (seat) return true;
  const [result] = await db
    .select({ id: schema.results.id })
    .from(schema.results)
    .where(and(eq(schema.results.gameDayId, gameDayId), eq(schema.results.playerId, me.id)))
    .limit(1);
  return Boolean(result);
}
