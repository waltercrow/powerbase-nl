"use client";

import { useState } from "react";
import { fillMissingDecks } from "@/app/actions/decks";
import { Modal } from "@/components/Modal";

/** Preenche todos os dias sem deck, depois de confirmar (os decks ficam travados). */
export function FillAll({ versionId, label, count }: { versionId: number; label: string; count: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Usar {label} em {count === 1 ? "ele" : "todos"}</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Confirmar o deck?">
        <form action={fillMissingDecks}>
          <input type="hidden" name="deckVersionId" value={versionId} />
          <p>
            Marcar <strong>{label}</strong> em {count === 1 ? "1 dia sem deck" : `${count} dias sem deck`}?
          </p>
          <p className="modal-warn">Depois de confirmado, o deck fica travado. Para trocar, só com pedido aprovado pelo organizador.</p>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={() => setOpen(false)}>Cancelar</button>
            <button type="submit">Confirmar e travar</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
