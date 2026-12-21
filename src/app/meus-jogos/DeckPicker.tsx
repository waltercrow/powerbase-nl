"use client";

import { startTransition, useActionState, useState } from "react";
import { cancelDeckChange, requestDeckChange, setResultDeck } from "@/app/actions/decks";
import type { ActionState } from "@/app/actions/state";
import { Modal } from "@/components/Modal";

export type DeckOption = { id: number; label: string };
export type PendingChange = { id: number; toName: string } | null;

/**
 * Deck de um dia. Sem deck: o jogador escolhe e confirma, e o deck fica travado.
 * Travado: só muda com pedido de troca aprovado pelo organizador.
 */
export function DeckPicker({
  resultId,
  dateLabel,
  value,
  options,
  pending,
}: {
  resultId: number;
  dateLabel: string;
  value: number | null;
  options: DeckOption[];
  pending: PendingChange;
}) {
  const [choice, setChoice] = useState("");
  const [askChange, setAskChange] = useState(false);
  const [saveState, save, saving] = useActionState(setResultDeck, {} as ActionState);
  const [reqState, request, requesting] = useActionState(requestDeckChange, {} as ActionState);
  const current = options.find((o) => o.id === value);
  const chosen = options.find((o) => String(o.id) === choice);

  if (!value) {
    return (
      <div className="mj-pick">
        <select value={choice} aria-label="Deck jogado" className="missing" onChange={(e) => setChoice(e.target.value)}>
          <option value="">Escolha o deck…</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
        {saveState.error && <span className="mj-status err">{saveState.error}</span>}
        <Modal open={Boolean(chosen)} onClose={() => setChoice("")} title="Confirmar o deck?">
          <p>
            Você jogou com <strong>{chosen?.label}</strong> em {dateLabel}?
          </p>
          <p className="modal-warn">Depois de confirmado, o deck fica travado. Para trocar, só com pedido aprovado pelo organizador.</p>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={() => setChoice("")}>Cancelar</button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                const fd = new FormData();
                fd.set("resultId", String(resultId));
                fd.set("deckVersionId", choice);
                startTransition(() => save(fd));
                setChoice("");
              }}
            >
              Confirmar e travar
            </button>
          </div>
        </Modal>
      </div>
    );
  }

  return (
    <div className="mj-locked">
      <span className="mj-deck" title="Deck travado">
        <i className="lock" aria-hidden /> {current?.label ?? "Deck"}
      </span>
      {pending ? (
        <form action={cancelDeckChange} className="mj-pending">
          <input type="hidden" name="id" value={pending.id} />
          <small>Troca para {pending.toName} aguardando o organizador</small>
          <button type="submit" className="linklike">Cancelar pedido</button>
        </form>
      ) : reqState.message ? (
        <small className="mj-sent">{reqState.message}</small>
      ) : (
        <button type="button" className="linklike" onClick={() => setAskChange(true)}>Pedir troca</button>
      )}
      <Modal open={askChange} onClose={() => setAskChange(false)} title="Pedir troca de deck">
        <form
          action={(fd) => {
            startTransition(() => request(fd));
            setAskChange(false);
          }}
        >
          <input type="hidden" name="resultId" value={resultId} />
          <p>
            O deck de {dateLabel} está travado em <strong>{current?.label}</strong>. O organizador vai receber o pedido e aprovar ou recusar.
          </p>
          <label>
            Trocar para
            <select name="deckVersionId" required defaultValue="">
              <option value="" disabled>Escolha</option>
              {options.filter((o) => o.id !== value).map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </label>
          <label>
            Motivo (opcional)
            <input name="reason" maxLength={200} placeholder="ex.: marquei o deck errado" />
          </label>
          {reqState.error && <p className="error">{reqState.error}</p>}
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={() => setAskChange(false)}>Cancelar</button>
            <button type="submit" disabled={requesting}>Enviar pedido</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
