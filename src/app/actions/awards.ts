"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { awardByKey } from "@/lib/awards";

/** Organizador entrega uma conquista a um jogador, ligada ao dia de jogo. */
export async function grantAward(formData: FormData) {
  await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const playerId = Number(formData.get("playerId"));
  const award = String(formData.get("award") ?? "");
  const back = `/organizador/dias/${gameDayId}#conquistas`;
  if (!playerId || !awardByKey.has(award)) redirect(back);
  const db = await getDb();
  await db.insert(schema.playerAwards).values({ playerId, award, gameDayId, note: String(formData.get("note") ?? "").trim().slice(0, 200) });
  revalidatePath(`/jogadores/${playerId}`);
  redirect(back);
}

/** Organizador desfaz uma conquista entregue por engano. */
export async function revokeAward(formData: FormData) {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [row] = await db.delete(schema.playerAwards).where(eq(schema.playerAwards.id, id)).returning();
  if (row) revalidatePath(`/jogadores/${row.playerId}`);
  redirect(`/organizador/dias/${formData.get("gameDayId")}#conquistas`);
}
