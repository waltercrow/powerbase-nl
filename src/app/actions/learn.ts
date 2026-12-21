"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { currentPlayer } from "@/lib/session";
import { todayIso } from "@/lib/dates";
import { UNIT_KEYS } from "@/lib/course";
import { notify } from "@/lib/notify";

export type LearnResult = { done: string[]; neofito: boolean; justEarned: boolean } | null;

/** Marca unidades do curso como concluídas. Ao concluir todas, entrega a conquista Neófito (uma vez só). */
export async function saveLearnProgress(units: string[]): Promise<LearnResult> {
  const player = await currentPlayer();
  if (!player) return null;
  const valid = [...new Set(units)].filter((u) => UNIT_KEYS.has(u));
  const db = await getDb();
  if (valid.length) {
    await db
      .insert(schema.learnProgress)
      .values(valid.map((unit) => ({ playerId: player.id, unit })))
      .onConflictDoNothing();
  }
  const rows = await db.select({ unit: schema.learnProgress.unit }).from(schema.learnProgress).where(eq(schema.learnProgress.playerId, player.id));
  const done = rows.map((r) => r.unit).filter((u) => UNIT_KEYS.has(u));
  const [has] = await db
    .select({ id: schema.playerAwards.id })
    .from(schema.playerAwards)
    .where(and(eq(schema.playerAwards.playerId, player.id), eq(schema.playerAwards.award, "neofito")));
  let justEarned = false;
  if (!has && done.length === UNIT_KEYS.size) {
    await db.insert(schema.playerAwards).values({ playerId: player.id, award: "neofito", date: todayIso(), note: "Concluiu o curso da aba Aprender" });
    await notify([player.id], "Você concluiu o curso de VTES e ganhou a conquista Neófito!", `/jogadores/${player.id}`);
    revalidatePath("/", "layout");
    justEarned = true;
  }
  return { done, neofito: Boolean(has) || justEarned, justEarned };
}

/** Desmarca uma unidade (a conquista, se já ganha, continua). */
export async function unmarkLearnUnit(unit: string): Promise<void> {
  const player = await currentPlayer();
  if (!player) return;
  const db = await getDb();
  await db.delete(schema.learnProgress).where(and(eq(schema.learnProgress.playerId, player.id), eq(schema.learnProgress.unit, unit)));
}
