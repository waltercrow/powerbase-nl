import "server-only";
import { and, desc, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { deckCounts, deckHash, importDeck } from "./krcg";
import { notify } from "./notify";

/** De quanto em quanto tempo o site confere cada deck na origem. */
const EVERY_HOURS = 6;

/**
 * Confere na origem (VDB, Amaranth, VTES Decks) os decks importados por link do jogador.
 * Se a lista mudou, guarda uma versão nova e avisa o jogador. As versões antigas ficam,
 * então os dias de jogo já lançados continuam com a lista que foi usada.
 */
export async function syncPlayerDecks(playerId: number) {
  const db = await getDb();
  const limit = new Date(Date.now() - EVERY_HOURS * 3_600_000);
  const due = await db
    .select()
    .from(schema.decks)
    .where(
      and(
        eq(schema.decks.playerId, playerId),
        isNotNull(schema.decks.sourceUrl),
        or(isNull(schema.decks.checkedAt), lt(schema.decks.checkedAt, limit)),
      ),
    )
    .limit(10);
  for (const deck of due) {
    // Marca antes, para dois acessos seguidos não buscarem o mesmo deck.
    await db.update(schema.decks).set({ checkedAt: new Date() }).where(eq(schema.decks.id, deck.id));
    try {
      const imported = await importDeck(deck.sourceUrl!);
      const [latest] = await db
        .select()
        .from(schema.deckVersions)
        .where(eq(schema.deckVersions.deckId, deck.id))
        .orderBy(desc(schema.deckVersions.version))
        .limit(1);
      const hash = deckHash(imported.cards);
      if (latest && latest.hash === hash) continue;
      const { crypt, library } = deckCounts(imported.cards);
      const version = (latest?.version ?? 0) + 1;
      await db.insert(schema.deckVersions).values({ deckId: deck.id, version, cards: imported.cards, hash, cryptCount: crypt, libraryCount: library });
      await notify([playerId], `Seu deck "${deck.name}" mudou na origem e foi atualizado sozinho (versão ${version}).`, `/meus-decks?deck=${deck.id}`);
    } catch {
      // Origem fora do ar ou link removido: tenta de novo na próxima vez.
    }
  }
}
