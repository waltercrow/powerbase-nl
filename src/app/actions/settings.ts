"use server";

import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { requireOrganizer } from "@/lib/auth";
import type { ActionState } from "./state";

/** Salva as configurações gerais do playgroup. */
export async function saveSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const db = await getDb();
  const seatingDraw = formData.get("seatingDraw") === "on" ? "1" : "0";
  await db
    .insert(schema.appSettings)
    .values({ key: "seatingDraw", value: seatingDraw })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: seatingDraw, updatedAt: new Date() } });
  const autoPublish = formData.get("autoPublish") === "on" ? "1" : "0";
  await db
    .insert(schema.appSettings)
    .values({ key: "autoPublish", value: autoPublish })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: autoPublish, updatedAt: new Date() } });
  const retroPlayers = formData.get("retroPlayers") === "on" ? "1" : "0";
  await db
    .insert(schema.appSettings)
    .values({ key: "retroPlayers", value: retroPlayers })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: retroPlayers, updatedAt: new Date() } });
  await logAction(me.id, "config.salvar", `sorteio de lugares ${seatingDraw === "1" ? "ligado" : "desligado"}, pontos ${autoPublish === "1" ? "ao encerrar a mesa" : "só depois da validação"}, bloco da retrospectiva ${retroPlayers === "1" ? "aberto aos jogadores" : "só para o organizador"}`);
  revalidatePath("/", "layout");
  return { message: "Configurações salvas." };
}
