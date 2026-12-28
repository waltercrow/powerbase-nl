"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { requireOrganizer } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { notify } from "@/lib/notify";
import { isVoidTable } from "@/lib/openSlot";
import { recomputeDay } from "@/lib/results";
import type { ActionState } from "./state";

function paths(gameDayId: number) {
  for (const p of ["/leaderboard", "/jogadores", "/market-square", "/meus-jogos", "/retrospectiva", "/jogar", `/mesa/${gameDayId}`, `/organizador/dias/${gameDayId}`, "/organizador/dias"]) revalidatePath(p);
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
  const now = new Date();
  const tableKey = (x: { round: number; tableNumber: number }) => `${x.round}-${x.tableNumber}`;
  const seatsOf = (k: string) => seats.filter((s) => tableKey(s) === k);
  const clockOf = (k: string) => clocks.find((c) => tableKey(c) === k);
  const all = [...new Set([...seats, ...clocks].map(tableKey))];
  // Entram as mesas marcadas que têm resultado. Saem as marcadas como abertas por engano, conferidas de novo aqui.
  const count = new Set(formData.getAll("count").map(String));
  const dropped = new Set(formData.getAll("drop").map(String));
  const todo = all.filter((k) => count.has(k) && !clockOf(k)?.validatedAt && seatsOf(k).length > 0 && seatsOf(k).every((s) => s.vp != null));
  const drop = all.filter((k) => dropped.has(k) && !todo.includes(k) && isVoidTable(seatsOf(k), clockOf(k), now.getTime()));
  if (!todo.length && !drop.length && all.length) return day.validatedAt ? { message: "Este dia já está no placar oficial." } : { error: "Nenhuma mesa marcada para contar. Encerre a mesa ou marque as que valem." };
  for (const k of drop) {
    const [round, tableNumber] = k.split("-").map(Number);
    await db.delete(schema.tableSeats).where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round), eq(schema.tableSeats.tableNumber, tableNumber)));
    await db.delete(schema.tableClocks).where(and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, round), eq(schema.tableClocks.tableNumber, tableNumber)));
    await db.delete(schema.notifications).where(eq(schema.notifications.href, `/mesa/${gameDayId}/${round}/${tableNumber}`));
    await logAction(me.id, "mesa.cancelar", `${round}ª partida, mesa ${tableNumber}: apagou a mesa aberta por engano`, gameDayId);
  }
  for (const k of todo) {
    const [round, tableNumber] = k.split("-").map(Number);
    await db
      .insert(schema.tableClocks)
      .values({ gameDayId, round, tableNumber, validatedAt: now, validatedBy: me.id })
      .onConflictDoUpdate({ target: [schema.tableClocks.gameDayId, schema.tableClocks.round, schema.tableClocks.tableNumber], set: { validatedAt: now, validatedBy: me.id } });
  }
  if (all.length && !todo.length) {
    paths(gameDayId);
    return { message: `${drop.length} ${drop.length === 1 ? "mesa aberta por engano foi apagada" : "mesas abertas por engano foram apagadas"}.` };
  }
  await recomputeDay(gameDayId);
  const rows = await db.select({ playerId: schema.results.playerId }).from(schema.results).where(eq(schema.results.gameDayId, gameDayId));
  if (!rows.length) return { error: "Ainda não há resultados neste dia." };
  if (!day.validatedAt) await db.update(schema.gameDays).set({ validatedAt: now, validatedBy: me.id }).where(eq(schema.gameDays.id, gameDayId));
  await logAction(me.id, "dia.validar", `validou ${shortDate(day.date)} e publicou no placar oficial (${rows.length} jogadores)`, gameDayId);
  await notify(rows.map((r) => r.playerId), `Os resultados de ${shortDate(day.date)} foram validados e já estão no placar oficial.`, "/leaderboard");
  paths(gameDayId);
  return { message: `Pontos publicados. Os resultados de ${rows.length} jogadores entraram no placar oficial e cada um recebeu o aviso.` };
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
