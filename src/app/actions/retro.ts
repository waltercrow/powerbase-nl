"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { requireOrganizer, requirePlayer } from "@/lib/auth";
import { todayIso } from "@/lib/dates";
import { SABBAT_AWARDS } from "@/lib/retroBlock";
import { dayGalleryOpen, retroContribOpen } from "@/lib/settings";
import type { ActionState } from "./state";

const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

async function contributor() {
  const me = await requirePlayer();
  return (await retroContribOpen(me)) ? me : null;
}

async function ownUpload(id: number, playerId: number) {
  if (!id) return null;
  const db = await getDb();
  const [u] = await db.select({ id: schema.uploads.id }).from(schema.uploads).where(and(eq(schema.uploads.id, id), eq(schema.uploads.playerId, playerId)));
  return u?.id ?? null;
}

/** Galeria da noite: manda uma foto do dia de jogo. */
export async function addDayPhoto(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const gameDayId = Number(formData.get("gameDayId"));
  const me = (await dayGalleryOpen(player, gameDayId)) ? player : null;
  if (!me) return { error: "Só quem jogou nesta noite sobe fotos na galeria." };
  const uploadId = await ownUpload(Number(formData.get("uploadId")), me.id);
  if (!uploadId) return { error: "Escolha uma foto." };
  const db = await getDb();
  await db.insert(schema.dayPhotos).values({ gameDayId, uploadId, playerId: me.id, caption: clean(formData.get("caption"), 140) });
  revalidatePath(`/mesa/${gameDayId}`);
  revalidatePath("/retrospectiva");
  return { message: "Foto guardada para a Galeria da noite." };
}

export async function deleteDayPhoto(formData: FormData) {
  const me = await requirePlayer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [p] = await db.select().from(schema.dayPhotos).where(eq(schema.dayPhotos.id, id));
  if (!p || (p.playerId !== me.id && !me.isOrganizer)) return;
  await db.delete(schema.dayPhotos).where(eq(schema.dayPhotos.id, id));
  revalidatePath(`/mesa/${p.gameDayId}`);
  revalidatePath("/retrospectiva");
}

/** Diário de caçada: a frase do jogador sobre a mesa (vazio apaga). */
export async function saveTableNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await contributor();
  if (!me) return { error: "O bloco da retrospectiva ainda não abriu para os jogadores." };
  const key = { gameDayId: Number(formData.get("gameDayId")), round: Number(formData.get("round")), tableNumber: Number(formData.get("tableNumber")) };
  const text = clean(formData.get("text"), 200);
  const db = await getDb();
  const [seat] = await db
    .select({ id: schema.tableSeats.id })
    .from(schema.tableSeats)
    .where(and(eq(schema.tableSeats.gameDayId, key.gameDayId), eq(schema.tableSeats.round, key.round), eq(schema.tableSeats.tableNumber, key.tableNumber), eq(schema.tableSeats.playerId, me.id)));
  if (!seat) return { error: "Só quem jogou a mesa escreve no diário dela." };
  const where = and(eq(schema.tableNotes.gameDayId, key.gameDayId), eq(schema.tableNotes.round, key.round), eq(schema.tableNotes.tableNumber, key.tableNumber), eq(schema.tableNotes.playerId, me.id));
  await db.delete(schema.tableNotes).where(where);
  if (text) await db.insert(schema.tableNotes).values({ ...key, playerId: me.id, text });
  revalidatePath(`/mesa/${key.gameDayId}/${key.round}/${key.tableNumber}`);
  return { message: text ? "Frase guardada no Diário de caçada." : "Frase apagada." };
}

/** Momentos da temporada: o organizador marca um lance. */
export async function saveMoment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const date = String(formData.get("date") ?? "");
  const title = clean(formData.get("title"), 100);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) return { error: "Informe a data e o título do momento." };
  const db = await getDb();
  await db.insert(schema.moments).values({
    year: Number(date.slice(0, 4)),
    date,
    title,
    text: clean(formData.get("text"), 600),
    uploadId: await ownUpload(Number(formData.get("uploadId")), me.id),
    createdBy: me.id,
  });
  await logAction(me.id, "retro.momento", `marcou o momento "${title}"`);
  revalidatePath("/retrospectiva");
  return { message: "Momento marcado." };
}

export async function deleteMoment(formData: FormData) {
  await requireOrganizer();
  const db = await getDb();
  await db.delete(schema.moments).where(eq(schema.moments.id, Number(formData.get("id"))));
  revalidatePath("/retrospectiva");
}

/** Prêmios do Sabá e Cartas malditas: um voto por categoria no ano (votar de novo troca o voto). */
export async function castVote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await contributor();
  if (!me) return { error: "O bloco da retrospectiva ainda não abriu para os jogadores." };
  const year = Number(formData.get("year"));
  const cat = SABBAT_AWARDS.find((c) => c.key === formData.get("category"));
  const choice = clean(formData.get("choice"), 80);
  if (!cat || !choice || year !== Number(todayIso().slice(0, 4))) return { error: "Escolha o seu voto." };
  if (cat.pick === "player" && Number(choice) === me.id) return { error: "Não vale votar em si mesmo." };
  const db = await getDb();
  await db
    .insert(schema.retroVotes)
    .values({ year, category: cat.key, voterId: me.id, choice, note: clean(formData.get("note"), 200) })
    .onConflictDoUpdate({
      target: [schema.retroVotes.year, schema.retroVotes.category, schema.retroVotes.voterId],
      set: { choice, note: clean(formData.get("note"), 200), createdAt: new Date() },
    });
  revalidatePath("/retrospectiva/votacao");
  return { message: "Voto guardado. O resultado sai na retrospectiva." };
}

/** Cápsula do tempo: a previsão do jogador para a temporada (só até 15 de dezembro). */
export async function savePrediction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await contributor();
  if (!me) return { error: "O bloco da retrospectiva ainda não abriu para os jogadores." };
  const today = todayIso();
  const year = Number(today.slice(0, 4));
  if (today > `${year}-12-15`) return { error: "A cápsula deste ano já fechou. Ela abre na retrospectiva." };
  const text = clean(formData.get("text"), 600);
  const db = await getDb();
  if (!text) await db.delete(schema.predictions).where(and(eq(schema.predictions.year, year), eq(schema.predictions.playerId, me.id)));
  else
    await db
      .insert(schema.predictions)
      .values({ year, playerId: me.id, text })
      .onConflictDoUpdate({ target: [schema.predictions.year, schema.predictions.playerId], set: { text, updatedAt: new Date() } });
  revalidatePath("/retrospectiva/capsula");
  return { message: text ? "Previsão guardada na cápsula." : "Previsão apagada." };
}
