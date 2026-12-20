"use client";

import { useState } from "react";
import { deleteDeck } from "@/app/actions/decks";
import { Modal } from "@/components/Modal";

/** Apagar deck, com confirmação. */
export function DeleteDeck({ deckId, name }: { deckId: number; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="linklike danger" onClick={() => setOpen(true)}>Apagar deck</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Apagar o deck?">
        <form action={deleteDeck}>
          <input type="hidden" name="deckId" value={deckId} />
          <p>
            <strong>{name}</strong> e todas as versões dele serão apagados. Isso não pode ser desfeito.
          </p>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={() => setOpen(false)}>Cancelar</button>
            <button type="submit" className="danger">Apagar</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
