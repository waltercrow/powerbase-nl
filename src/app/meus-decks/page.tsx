import { importNewDeck, refreshDeck } from "@/app/actions/decks";
import { ActionForm } from "@/components/ActionForm";
import { DeckList } from "@/components/DeckList";
import { requirePlayer } from "@/lib/auth";
import { playerDecks } from "@/lib/queries";

const SOURCE: Record<string, string> = { vdb: "VDB", amaranth: "Amaranth", vtesdecks: "VTES Decks", texto: "texto" };

export default async function MeusDecksPage() {
  const player = await requirePlayer();
  const decks = await playerDecks(player.id);
  return (
    <>
      <h1>Meus decks</h1>
      <div className="card">
        <h3>Importar deck</h3>
        <ActionForm action={importNewDeck} submitLabel="Importar">
          <label>
            Link do VDB, Amaranth ou VTES Decks, ou a lista em texto (TWD, Lackey, JOL)
            <textarea name="input" required placeholder="https://vdb.im/decks/..." />
          </label>
          <label>Nome (opcional, senão usa o da origem) <input name="name" /></label>
        </ActionForm>
      </div>

      {decks.map(({ deck, versions }) => {
        const latest = versions[0];
        return (
          <details className="card" key={deck.id}>
            <summary>
              <strong>{deck.name}</strong> · versão {latest.version} · cripta {latest.cryptCount} · biblioteca {latest.libraryCount} ·{" "}
              <span className="muted">via {SOURCE[deck.source] ?? deck.source}</span>
            </summary>
            {deck.sourceUrl && (
              <ActionForm action={refreshDeck} submitLabel="Atualizar do link">
                <input type="hidden" name="deckId" value={deck.id} />
                <p className="muted"><a href={deck.sourceUrl} target="_blank" rel="noreferrer">{deck.sourceUrl}</a></p>
              </ActionForm>
            )}
            <DeckList cards={latest.cards} />
          </details>
        );
      })}
    </>
  );
}
