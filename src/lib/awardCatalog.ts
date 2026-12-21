import "server-only";
import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { AWARDS, type AwardDef } from "./awards";

/** Catálogo completo: as conquistas e destaques prontos mais as conquistas criadas pelo organizador. */
export async function awardCatalog(): Promise<Map<string, AwardDef>> {
  const db = await getDb();
  const custom = await db.select().from(schema.achievementDefs).orderBy(asc(schema.achievementDefs.name));
  const map = new Map<string, AwardDef>(AWARDS.map((a) => [a.key, { ...a, active: true }]));
  for (const c of custom) map.set(`c${c.id}`, { key: `c${c.id}`, kind: "conquista", name: c.name, how: c.description, custom: true, active: c.active });
  return map;
}
