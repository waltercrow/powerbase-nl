"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { parseCardList } from "@/lib/collection";
import type { ActionState } from "./state";

/** Importa a coleção colada em texto. "Somar" adiciona às cópias que já estão; "Substituir" troca a coleção inteira. */
export async function importCollection(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requirePlayer();
  const list = parseCardList(String(formData.get("list") ?? "").slice(0, 200_000));
  if (!list.size) return { error: "Nenhuma carta reconhecida. Use uma carta por linha, como \"2x Govern the Unaligned\"." };
  const replace = formData.get("mode") === "replace";
  const db = await getDb();
  const where = eq(schema.collection.playerId, me.id);
  const current = replace ? new Map<string, number>() : new Map((await db.select().from(schema.collection).where(where)).map((r) => [r.cardName, r.count]));
  if (replace) await db.delete(schema.collection).where(where);
  for (const [cardName, n] of list) {
    const count = Math.min((current.get(cardName) ?? 0) + n, 999);
    await db
      .insert(schema.collection)
      .values({ playerId: me.id, cardName, count })
      .onConflictDoUpdate({ target: [schema.collection.playerId, schema.collection.cardName], set: { count } });
  }
  revalidatePath("/colecao");
  return { message: `${list.size} cartas ${replace ? "na coleção" : "somadas à coleção"}.` };
}

/** Muda as cópias de uma carta. Zero tira a carta da coleção. */
export async function setCollectionCount(formData: FormData) {
  const me = await requirePlayer();
  const cardName = String(formData.get("cardName") ?? "").trim().slice(0, 120);
  const count = Math.max(0, Math.min(999, Math.floor(Number(formData.get("count")) || 0)));
  if (!cardName) return;
  const db = await getDb();
  const where = and(eq(schema.collection.playerId, me.id), eq(schema.collection.cardName, cardName));
  if (count === 0) await db.delete(schema.collection).where(where);
  else
    await db
      .insert(schema.collection)
      .values({ playerId: me.id, cardName, count })
      .onConflictDoUpdate({ target: [schema.collection.playerId, schema.collection.cardName], set: { count } });
  revalidatePath("/colecao");
}
