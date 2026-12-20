"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { parseDecimal, validateResult } from "@/lib/ranking";
import type { ActionState } from "./state";

export async function createGameDay(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const date = String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Informe a data do dia de jogo." };
  const location = String(formData.get("location") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const db = await getDb();
  const [day] = await db.insert(schema.gameDays).values({ date, location, notes }).returning();
  redirect(`/organizador/dias/${day.id}`);
}

export async function updateGameDay(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const date = String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Data inválida." };
  const db = await getDb();
  await db
    .update(schema.gameDays)
    .set({ date, location: String(formData.get("location") ?? "").trim(), notes: String(formData.get("notes") ?? "").trim() })
    .where(eq(schema.gameDays.id, id));
  revalidatePath(`/organizador/dias/${id}`);
  return { message: "Dia de jogo salvo." };
}

export async function deleteGameDay(formData: FormData) {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  if (formData.get("confirm") !== "on") redirect(`/organizador/dias/${id}`);
  const db = await getDb();
  await db.delete(schema.gameDays).where(eq(schema.gameDays.id, id));
  redirect("/organizador/dias");
}

/**
 * Salva os resultados do dia: para cada jogador, mesas, VP e GW.
 * Linha com mesas em branco remove o resultado do jogador naquele dia.
 */
export async function saveResults(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const db = await getDb();
  const players = await db.select().from(schema.players);
  const nameOf = new Map(players.map((p) => [p.id, p.name]));

  const upserts: { playerId: number; tables: number; vp: number; gw: number }[] = [];
  const removals: number[] = [];
  const errors: string[] = [];

  for (const p of players) {
    const tablesRaw = formData.get(`tables_${p.id}`);
    if (tablesRaw === null) continue; // jogador não estava no formulário
    if (String(tablesRaw).trim() === "" || String(tablesRaw).trim() === "0") {
      removals.push(p.id);
      continue;
    }
    const tables = parseDecimal(tablesRaw);
    const vp = parseDecimal(formData.get(`vp_${p.id}`) || "0");
    const gw = parseDecimal(formData.get(`gw_${p.id}`) || "0");
    const err = validateResult({ tables, vp, gw });
    if (err) errors.push(`${nameOf.get(p.id)}: ${err}`);
    else upserts.push({ playerId: p.id, tables, vp, gw });
  }

  if (errors.length) return { errors };

  for (const r of upserts) {
    await db
      .insert(schema.results)
      .values({ gameDayId, ...r })
      .onConflictDoUpdate({
        target: [schema.results.gameDayId, schema.results.playerId],
        set: { tables: r.tables, vp: r.vp, gw: r.gw, updatedAt: new Date() },
      });
  }
  if (removals.length) {
    await db
      .delete(schema.results)
      .where(and(eq(schema.results.gameDayId, gameDayId), inArray(schema.results.playerId, removals)));
  }
  revalidatePath(`/organizador/dias/${gameDayId}`);
  revalidatePath("/leaderboard");
  return { message: `Resultados salvos: ${upserts.length} jogador(es).` };
}
