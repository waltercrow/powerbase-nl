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
  await logAction(me.id, "config.salvar", `sorteio de lugares ${seatingDraw === "1" ? "ligado" : "desligado"}`);
  revalidatePath("/", "layout");
  return { message: "Configurações salvas." };
}
