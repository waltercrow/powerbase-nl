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
  const n = count(formData.get("count"));
  await db.insert(schema.cardRequests).values({ playerId: player.id, cardName, count: n, offer });
  // Avisa quem tem a carta na vitrine.
  const spare = await db.select({ playerId: schema.trades.playerId, cardName: schema.trades.cardName }).from(schema.trades).where(eq(schema.trades.kind, "tenho"));
  const owners = spare.filter((t) => t.playerId !== player.id && t.cardName.toLowerCase() === cardName.toLowerCase()).map((t) => t.playerId);
  await notify(owners, `${player.name} pediu ${n} ${cardName}, que está na sua vitrine${offer ? ` e oferece ${offer}` : ""}.`, "/market-square?aba=ajudar");
  revalidatePath("/market-square");
  return { message: owners.length ? `Pedido publicado. ${owners.length === 1 ? "Uma pessoa tem" : `${owners.length} pessoas têm`} essa carta na vitrine e já foi avisada.` : "Pedido publicado no mural." };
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

/** Coloca uma carta na vitrine "Tenho para trocar". */
export async function addSpareCard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const cardName = clean(formData.get("cardName"), 80);
  if (cardName.length < 2) return { error: "Escreva o nome da carta." };
  const n = count(formData.get("count"));
  const db = await getDb();
  const mine = await db.select().from(schema.trades).where(and(eq(schema.trades.playerId, player.id), eq(schema.trades.kind, "tenho")));
  const same = mine.find((t) => t.cardName.toLowerCase() === cardName.toLowerCase());
  if (same) await db.update(schema.trades).set({ count: n }).where(eq(schema.trades.id, same.id));
  else await db.insert(schema.trades).values({ playerId: player.id, kind: "tenho", cardName, count: n });
  const open = await db.select().from(schema.cardRequests).where(eq(schema.cardRequests.status, "aberto"));
  const wanted = open.filter((r) => r.playerId !== player.id && r.cardName.toLowerCase() === cardName.toLowerCase()).length;
  revalidatePath("/market-square");
  return { message: wanted ? `Na vitrine. Já tem ${wanted === 1 ? "um pedido aberto" : `${wanted} pedidos abertos`} dessa carta no mural.` : "Carta colocada na vitrine." };
}

/** Tira uma carta da vitrine. */
export async function removeSpareCard(formData: FormData) {
  const player = await requirePlayer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  await db.delete(schema.trades).where(and(eq(schema.trades.id, id), eq(schema.trades.playerId, player.id)));
  revalidatePath("/market-square");
}
