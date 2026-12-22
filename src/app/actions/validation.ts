"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { requireOrganizer } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { notify } from "@/lib/notify";
import { recomputeDay } from "@/lib/results";
import type { ActionState } from "./state";

function paths(gameDayId: number) {
  for (const p of ["/leaderboard", "/jogadores", "/market-square", "/meus-jogos", "/retrospectiva", `/mesa/${gameDayId}`, `/organizador/dias/${gameDayId}`, "/organizador/dias"]) revalidatePath(p);
  revalidatePath("/jogadores/[id]", "page");
}

/** O organizador confere a parcial e publica o dia no placar oficial. Todos que jogaram recebem o aviso. */
export async function validateDay(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day) return { error: "Dia de jogo não encontrado." };
  const [seats, clocks] = await Promise.all([
    db.select().from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, gameDayId)),
    db.select().from(schema.tableClocks).where(eq(schema.tableClocks.gameDayId, gameDayId)),
  ]);
  const open = [...new Set(seats.filter((s) => s.vp == null).map((s) => `${s.round}ª partida, mesa ${s.tableNumber}`))];
  if (open.length) return { error: `Ainda há mesa sem resultado: ${open.join("; ")}. Encerre ou lance o VP antes de validar.` };
  // Valida de uma vez todas as mesas encerradas que ainda faltavam.
  const now = new Date();
  const keys = [...new Set(seats.map((s) => `${s.round}-${s.tableNumber}`))].map((k) => k.split("-").map(Number));
  const todo = keys.filter(([r, n]) => !clocks.some((c) => c.round === r && c.tableNumber === n && c.validatedAt));
  if (day.validatedAt && !todo.length) return { message: "Este dia já está no placar oficial." };
  for (const [round, tableNumber] of todo)
    await db
      .insert(schema.tableClocks)
      .values({ gameDayId, round, tableNumber, validatedAt: now, validatedBy: me.id })
      .onConflictDoUpdate({ target: [schema.tableClocks.gameDayId, schema.tableClocks.round, schema.tableClocks.tableNumber], set: { validatedAt: now, validatedBy: me.id } });
  await recomputeDay(gameDayId);
  const rows = await db.select({ playerId: schema.results.playerId }).from(schema.results).where(eq(schema.results.gameDayId, gameDayId));
  if (!rows.length) return { error: "Ainda não há resultados neste dia." };
  if (!day.validatedAt) await db.update(schema.gameDays).set({ validatedAt: now, validatedBy: me.id }).where(eq(schema.gameDays.id, gameDayId));
  await logAction(me.id, "dia.validar", `validou ${shortDate(day.date)} e publicou no placar oficial (${rows.length} jogadores)`, gameDayId);
  await notify(rows.map((r) => r.playerId), `Os resultados de ${shortDate(day.date)} foram validados e já estão no placar oficial.`, "/leaderboard");
  paths(gameDayId);
  return { message: `Dia validado. Os resultados de ${rows.length} jogadores entraram no placar oficial e cada um recebeu o aviso.` };
}

/** Tira o dia do placar oficial para corrigir alguma mesa. Ele volta a ser parcial até validar de novo. */
export async function reopenDay(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Escreva o motivo da correção. Ele fica no registro." };
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day) return { error: "Dia de jogo não encontrado." };
  if (!day.validatedAt) return { message: "Este dia ainda é parcial." };
  await db.update(schema.gameDays).set({ validatedAt: null, validatedBy: null }).where(eq(schema.gameDays.id, gameDayId));
  // As mesas voltam a ser parciais: saem do placar até serem validadas de novo.
  await db.update(schema.tableClocks).set({ validatedAt: null, validatedBy: null, submittedAt: null, submittedBy: null }).where(eq(schema.tableClocks.gameDayId, gameDayId));
  await recomputeDay(gameDayId);
  await logAction(me.id, "dia.reabrir", `tirou ${shortDate(day.date)} do placar oficial para corrigir: ${reason.slice(0, 200)}`, gameDayId);
  paths(gameDayId);
  return { message: "O dia voltou a ser parcial. Corrija as mesas e valide de novo." };
}
