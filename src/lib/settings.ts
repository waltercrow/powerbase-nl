import "server-only";
import { getDb, schema } from "@/db";

/** Configurações gerais do playgroup, com o valor padrão de cada uma. */
export const SETTINGS = {
  /** Sorteio de lugares na mesa (d30 e embaralhar). Desligado, as mesas são montadas à mão e o sorteio some das telas. */
  seatingDraw: { default: "0" },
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
