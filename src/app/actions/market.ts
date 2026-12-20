"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { notify } from "@/lib/notify";
import type { ActionState } from "./state";

const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
const count = (v: FormDataEntryValue | null) => Math.min(24, Math.max(1, Math.floor(Number(v) || 1)));

/** Pede uma carta no mural. */
export async function createCardRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const cardName = clean(formData.get("cardName"), 80);
  if (cardName.length < 2) return { error: "Escreva o nome da carta." };
  const offer = formData.get("trade") === "sim" ? clean(formData.get("offer"), 120) : "";
  if (formData.get("trade") === "sim" && !offer) return { error: "Diga o que você oferece em troca, ou marque que não oferece nada." };
  const db = await getDb();
  await db.insert(schema.cardRequests).values({ playerId: player.id, cardName, count: count(formData.get("count")), offer });
  revalidatePath("/market-square");
  return { message: "Pedido publicado no mural." };
}

/** Responde a um pedido: quantas cópias leva, em que dia e o que quer em troca. */
export async function answerCardRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const requestId = Number(formData.get("requestId"));
  const db = await getDb();
  const [req] = await db.select().from(schema.cardRequests).where(eq(schema.cardRequests.id, requestId));
  if (!req || req.status !== "aberto") return { error: "Esse pedido não está mais aberto." };
  if (req.playerId === player.id) return { error: "Esse pedido é seu." };
  const n = Math.min(count(formData.get("count")), req.count);
  const dayId = Number(formData.get("gameDayId")) || null;
  let dayLabel = "em data a combinar";
  if (dayId) {
    const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, dayId));
    if (!day) return { error: "Escolha um dia de jogo da lista." };
    dayLabel = `no dia ${shortDate(day.date)}`;
  }
  const wants = formData.get("trade") === "sim" ? clean(formData.get("wants"), 120) : "";
  if (formData.get("trade") === "sim" && !wants) return { error: "Diga o que você quer em troca, ou marque que não quer nada." };
  await db
    .insert(schema.cardOffers)
    .values({ requestId, playerId: player.id, count: n, gameDayId: dayId, wants })
    .onConflictDoUpdate({ target: [schema.cardOffers.requestId, schema.cardOffers.playerId], set: { count: n, gameDayId: dayId, wants } });
  await notify(
    [req.playerId],
    `${player.name} leva ${n} ${req.cardName} ${dayLabel}${wants ? ` e quer em troca: ${wants}` : ", sem troca"}.`,
    "/market-square?aba=meus",
  );
  revalidatePath("/market-square");
  return { message: "Resposta enviada. Quem pediu foi avisado." };
}

/** Tira a própria resposta de um pedido. */
export async function withdrawOffer(formData: FormData) {
  const player = await requirePlayer();
  const requestId = Number(formData.get("requestId"));
  const db = await getDb();
  await db.delete(schema.cardOffers).where(and(eq(schema.cardOffers.requestId, requestId), eq(schema.cardOffers.playerId, player.id)));
  revalidatePath("/market-square");
}

/** Quem pediu marca o pedido como combinado (ou reabre). */
export async function setRequestStatus(formData: FormData) {
  const player = await requirePlayer();
  const requestId = Number(formData.get("requestId"));
  const done = formData.get("status") === "combinado";
  const db = await getDb();
  const [req] = await db.select().from(schema.cardRequests).where(eq(schema.cardRequests.id, requestId));
  if (!req || req.playerId !== player.id) return;
  await db
    .update(schema.cardRequests)
    .set({ status: done ? "combinado" : "aberto", closedAt: done ? new Date() : null })
    .where(eq(schema.cardRequests.id, requestId));
  if (done) {
    const offers = await db.select({ playerId: schema.cardOffers.playerId }).from(schema.cardOffers).where(eq(schema.cardOffers.requestId, requestId));
    await notify(offers.map((o) => o.playerId), `${player.name} marcou como combinado o pedido de ${req.cardName}. Obrigado pela ajuda!`, "/market-square?aba=combinados");
  }
  revalidatePath("/market-square");
}

/** Apaga um pedido próprio. */
export async function deleteCardRequest(formData: FormData) {
  const player = await requirePlayer();
  const requestId = Number(formData.get("requestId"));
  const db = await getDb();
  await db.delete(schema.cardRequests).where(and(eq(schema.cardRequests.id, requestId), eq(schema.cardRequests.playerId, player.id)));
  revalidatePath("/market-square");
}
