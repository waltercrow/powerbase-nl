"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { awardByKey } from "@/lib/awards";

/** Organizador registra uma conquista ou um destaque, ligado ao dia de jogo. */
export async function grantAward(formData: FormData) {
  await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const playerId = Number(formData.get("playerId"));
  const award = String(formData.get("award") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);
  const def = awardByKey.get(award);
  const back = (erro = "") => redirect(`/organizador/dias/${gameDayId}${erro ? `?erro=${erro}` : ""}#${def?.kind === "conquista" ? "conquistas" : "destaques"}`);
  if (!playerId || !def) back();
  if (award === "outro" && !note) back("detalhe");
  const db = await getDb();
  if (def!.kind === "conquista") {
    const [has] = await db
      .select({ id: schema.playerAwards.id })
      .from(schema.playerAwards)
      .where(and(eq(schema.playerAwards.playerId, playerId), eq(schema.playerAwards.award, award)));
    if (has) back("repetida");
  }
  await db.insert(schema.playerAwards).values({ playerId, award, gameDayId, note });
  revalidatePath(`/jogadores/${playerId}`);
  back();
}

/** Organizador desfaz um registro feito por engano. */
export async function revokeAward(formData: FormData) {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [row] = await db.delete(schema.playerAwards).where(eq(schema.playerAwards.id, id)).returning();
  if (row) revalidatePath(`/jogadores/${row.playerId}`);
  redirect(`/organizador/dias/${formData.get("gameDayId")}`);
}
