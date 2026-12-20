"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { deckCounts, deckHash, DeckImportError, deckWarnings, importDeck } from "@/lib/krcg";
import type { ActionState } from "./state";

export async function importNewDeck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  let imported;
  try {
    imported = await importDeck(String(formData.get("input") ?? ""));
  } catch (e) {
    if (e instanceof DeckImportError) return { error: e.message };
    throw e;
  }
  const name = String(formData.get("name") ?? "").trim() || imported.name || "Deck sem nome";
  const { crypt, library } = deckCounts(imported.cards);
  const db = await getDb();
  const [deck] = await db
    .insert(schema.decks)
    .values({ playerId: player.id, name, source: imported.source, sourceUrl: imported.sourceUrl })
    .returning();
  await db.insert(schema.deckVersions).values({
    deckId: deck.id,
    version: 1,
    cards: imported.cards,
    hash: deckHash(imported.cards),
    cryptCount: crypt,
    libraryCount: library,
  });
  revalidatePath("/meus-decks");
  return { message: `"${name}" importado: cripta ${crypt}, biblioteca ${library}.`, warnings: deckWarnings(imported.cards) };
}

/** Reimporta o link salvo. Cria uma nova versão só se a lista mudou. */
export async function refreshDeck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const deckId = Number(formData.get("deckId"));
  const db = await getDb();
  const [deck] = await db
    .select()
    .from(schema.decks)
    .where(and(eq(schema.decks.id, deckId), eq(schema.decks.playerId, player.id)));
  if (!deck) return { error: "Deck não encontrado." };
  if (!deck.sourceUrl) return { error: "Esse deck veio de texto. Importe a lista nova como outro deck." };

  let imported;
  try {
    imported = await importDeck(deck.sourceUrl);
  } catch (e) {
    if (e instanceof DeckImportError) return { error: e.message };
    throw e;
  }
  const [latest] = await db
    .select()
    .from(schema.deckVersions)
    .where(eq(schema.deckVersions.deckId, deck.id))
    .orderBy(desc(schema.deckVersions.version))
    .limit(1);
  const hash = deckHash(imported.cards);
  if (latest && latest.hash === hash) return { message: "Nada mudou desde a última importação." };

  const { crypt, library } = deckCounts(imported.cards);
  const version = (latest?.version ?? 0) + 1;
  await db.insert(schema.deckVersions).values({
    deckId: deck.id,
    version,
    cards: imported.cards,
    hash,
    cryptCount: crypt,
    libraryCount: library,
  });
  revalidatePath("/meus-decks");
  return { message: `Versão ${version} salva.`, warnings: deckWarnings(imported.cards) };
}

/** Associa uma versão de deck a um resultado do próprio jogador (ou qualquer um, se organizador). */
export async function setResultDeck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const resultId = Number(formData.get("resultId"));
  const raw = String(formData.get("deckVersionId") ?? "");
  const deckVersionId = raw ? Number(raw) : null;
  const db = await getDb();

  const [result] = await db.select().from(schema.results).where(eq(schema.results.id, resultId));
  if (!result || (result.playerId !== player.id && !player.isOrganizer)) return { error: "Resultado não encontrado." };

  if (deckVersionId !== null) {
    const [owned] = await db
      .select({ id: schema.deckVersions.id })
      .from(schema.deckVersions)
      .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(and(eq(schema.deckVersions.id, deckVersionId), eq(schema.decks.playerId, result.playerId)));
    if (!owned) return { error: "Esse deck não é do jogador." };
  }
  await db.update(schema.results).set({ deckVersionId }).where(eq(schema.results.id, resultId));
  revalidatePath("/meus-jogos");
  revalidatePath("/leaderboard");
  return { message: "Deck registrado." };
}

/** Preenche de uma vez todos os dias do próprio jogador que estão sem deck. */
export async function fillMissingDecks(formData: FormData) {
  const player = await requirePlayer();
  const deckVersionId = Number(formData.get("deckVersionId"));
  const db = await getDb();
  const [owned] = await db
    .select({ id: schema.deckVersions.id })
    .from(schema.deckVersions)
    .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
    .where(and(eq(schema.deckVersions.id, deckVersionId), eq(schema.decks.playerId, player.id)));
  if (owned) {
    await db
      .update(schema.results)
      .set({ deckVersionId })
      .where(and(eq(schema.results.playerId, player.id), isNull(schema.results.deckVersionId)));
    revalidatePath("/meus-jogos");
    revalidatePath("/leaderboard");
  }
  redirect("/meus-jogos?ok=preenchidos");
}
