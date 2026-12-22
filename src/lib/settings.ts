import "server-only";
import { getDb, schema } from "@/db";

/** Configurações gerais do playgroup, com o valor padrão de cada uma. */
export const SETTINGS = {
  /** Sorteio de lugares na mesa (d30 e embaralhar). Desligado, as mesas são montadas à mão e o sorteio some das telas. */
  seatingDraw: { default: "0" },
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

/** Se o jogador pode ver e mandar coisas para o bloco da retrospectiva. */
export async function retroContribOpen(me: { isOrganizer: boolean } | null): Promise<boolean> {
  if (!me) return false;
  return me.isOrganizer || (await getSettings()).retroPlayers === "1";
}
