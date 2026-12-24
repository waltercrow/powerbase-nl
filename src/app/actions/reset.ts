"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { inArray, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { dropPhotos } from "@/lib/photoStore";
import { requireOrganizer } from "@/lib/auth";

/**
 * Apaga os dados de teste antes da temporada valer: dias de jogo, mesas, resultados, decks,
 * conquistas dadas, avisos, presença, trocas, pedidos de carta, progresso do Aprender e o registro.
 * As contas ficam (com nome, VEKN ID, foto e código), menos as marcadas para apagar.
 */
export async function resetTestData(formData: FormData) {
  const me = await requireOrganizer();
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "ZERAR") redirect("/organizador/zerar?erro=confirmar");
  const removeIds = formData
    .getAll("remove")
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0 && id !== me.id);
  const db = await getDb();
  await db.delete(schema.deckChangeRequests);
  await db.delete(schema.tableClocks);
  await db.delete(schema.tableSeats);
  await db.delete(schema.results);
  await db.delete(schema.playerAwards);
  await db.delete(schema.gameDays);
  await db.delete(schema.deckVersions);
  await db.delete(schema.decks);
  await db.delete(schema.notifications);
  await db.delete(schema.trades);
  await db.delete(schema.cardOffers);
  await db.delete(schema.cardRequests);
  await db.delete(schema.availability);
  await db.delete(schema.learnProgress);
  await db.delete(schema.auditLog);
  await db.delete(schema.postVotes);
  await db.delete(schema.posts);
  await db.delete(schema.chatThreads);
  await db.delete(schema.dayPhotos);
  await db.delete(schema.tableNotes);
  await db.delete(schema.moments);
  await db.delete(schema.retroVotes);
  await db.delete(schema.predictions);
  const images = await db.delete(schema.uploads).returning({ blobPath: schema.uploads.blobPath });
  await dropPhotos(images.map((i) => i.blobPath));
  await db.update(schema.players).set({ featuredAward: null, yearGoal: null }).where(ne(schema.players.id, 0));
  if (removeIds.length) await db.delete(schema.players).where(inArray(schema.players.id, removeIds));
  await logAction(
    me.id,
    "site.zerar",
    `apagou os dados de teste${removeIds.length ? ` e ${removeIds.length === 1 ? "1 conta" : `${removeIds.length} contas`}` : ""} antes da temporada começar`,
  );
  revalidatePath("/", "layout");
  redirect("/organizador/zerar?ok=1");
}
