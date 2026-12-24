import "server-only";
import { and, eq, isNotNull, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "./audit";
import { dropPhotos } from "./photoStore";

/** Dias sem entrar no site, depois do pedido, até a conta ser excluída. */
export const DELETION_DAYS = 30;

export const deletionDate = (requestedAt: Date) => new Date(requestedAt.getTime() + DELETION_DAYS * 86_400_000);

/**
 * Exclui as contas cujo pedido completou 30 dias sem o jogador entrar de novo.
 * Os dados pessoais saem (nome, VEKN ID, foto, decks, avisos, pedidos de carta...).
 * Os resultados e os lugares nas mesas ficam, anônimos, para o histórico dos outros jogadores não mudar.
 */
export async function purgeExpiredDeletions(now = new Date()) {
  const db = await getDb();
  const limit = new Date(now.getTime() - DELETION_DAYS * 86_400_000);
  const due = await db
    .select({ id: schema.players.id, sv: schema.players.sessionVersion })
    .from(schema.players)
    .where(and(isNotNull(schema.players.deletionRequestedAt), lte(schema.players.deletionRequestedAt, limit)));
  for (const p of due) {
    const mine = <T extends { playerId: unknown }>(t: T) => eq(t.playerId as never, p.id);
    const photos = await db.delete(schema.playerPhotos).where(mine(schema.playerPhotos)).returning({ blobPath: schema.playerPhotos.blobPath });
    await dropPhotos(photos.map((f) => f.blobPath));
    await db.delete(schema.availability).where(mine(schema.availability));
    await db.delete(schema.notifications).where(mine(schema.notifications));
    await db.delete(schema.trades).where(mine(schema.trades));
    await db.delete(schema.cardOffers).where(mine(schema.cardOffers));
    await db.delete(schema.cardRequests).where(mine(schema.cardRequests));
    await db.delete(schema.learnProgress).where(mine(schema.learnProgress));
    await db.delete(schema.playerAwards).where(mine(schema.playerAwards));
    await db.delete(schema.deckChangeRequests).where(mine(schema.deckChangeRequests));
    await db.delete(schema.decks).where(mine(schema.decks));
    await db.delete(schema.passkeys).where(mine(schema.passkeys));
    await db.delete(schema.passwordLogins).where(mine(schema.passwordLogins));
    await db.delete(schema.emailCodes).where(mine(schema.emailCodes));
    await db.delete(schema.accessRequests).where(mine(schema.accessRequests));
    await db.delete(schema.recoveryCodes).where(mine(schema.recoveryCodes));
    await db.delete(schema.pushSubscriptions).where(mine(schema.pushSubscriptions));
    await db.delete(schema.collection).where(mine(schema.collection));
    await db
      .update(schema.players)
      .set({
        name: `Jogador removido #${p.id}`,
        veknId: null,
        archonUid: null,
        accessCodeHash: null,
        email: null,
        emailHash: null,
        firebaseUid: null,
        isOrganizer: false,
        active: false,
        bio: "",
        favoriteClan: null,
        featuredAward: null,
        coverCardName: null,
        coverCardImg: null,
        yearGoal: null,
        showHistory: false,
        sessionVersion: p.sv + 1,
        deletionRequestedAt: null,
        deletedAt: now,
      })
      .where(eq(schema.players.id, p.id));
    await logAction(null, "conta.excluida", `excluiu a conta #${p.id} depois de 30 dias sem entrar (os resultados ficaram anônimos)`);
  }
  return due.length;
}
