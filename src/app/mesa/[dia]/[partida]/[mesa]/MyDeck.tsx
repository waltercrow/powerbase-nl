"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { declareDeck, uploadTableDeck } from "@/app/actions/decks";
import type { ActionState } from "@/app/actions/state";
import { ActionForm } from "@/components/ActionForm";

type Deck = { versionId: number; name: string; version: number };

/** O deck de quem está vendo a mesa: um toque escolhe, e dá para subir um deck novo sem sair daqui. */
export function MyDeck({ ids, decks, current, started, isOrganizer }: { ids: { gameDayId: number; round: number; tableNumber: number }; decks: Deck[]; current: { versionId: number; name: string } | null; started: boolean; isOrganizer: boolean }) {
  const [open, setOpen] = useState(current == null);
  const [state, action, pending] = useActionState(declareDeck, {} as ActionState);
  // Deck escolhido (aqui ou por um organizador): a caixa vira uma linha só.
  const chosen = current?.versionId;
  useEffect(() => setOpen(chosen == null), [chosen]);
  const pick = (versionId: number) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ ...ids, deckVersionId: versionId })) fd.set(k, String(v));
    startTransition(() => action(fd));
  };
  const canChange = !started || isOrganizer;
  if (current && !open)
    return (
      <p className="my-deck done">
        <span>Seu deck nesta mesa: <b>{current.name}</b></span>
        {canChange && <button type="button" className="linklike" onClick={() => setOpen(true)}>Trocar</button>}
      </p>
    );
  return (
    <section className="card my-deck" id="deck">
      <div className="my-deck-head">
        <h2>{started ? "Com qual deck você jogou?" : "Com qual deck você vai jogar?"}</h2>
        {current && <button type="button" className="linklike" onClick={() => setOpen(false)}>Fechar</button>}
      </div>
      {decks.length > 0 && (
        <div className="my-deck-list">
          {decks.map((d) => (
            <button key={d.versionId} type="button" className={`secondary${d.versionId === current?.versionId ? " on" : ""}`} disabled={pending} onClick={() => pick(d.versionId)}>
              <b>{d.name}</b>
              <small>{d.versionId === current?.versionId ? "escolhido" : `versão ${d.version}`}</small>
            </button>
          ))}
        </div>
      )}
      {state.error && <p className="msg error" role="alert">{state.error}</p>}
      <details open={decks.length === 0}>
        <summary>Subir um deck novo</summary>
        <ActionForm action={uploadTableDeck} submitLabel="Subir e usar nesta mesa">
          {Object.entries(ids).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <label>
            Link do VDB, Amaranth ou VTES Decks, ou a lista em texto
            <textarea name="input" required rows={3} placeholder="https://vdb.im/decks/..." />
          </label>
          <label>
            Nome do deck (opcional)
            <input name="name" maxLength={80} placeholder="usa o nome da origem" />
          </label>
        </ActionForm>
      </details>
    </section>
  );
}
