"use client";

import { startTransition, useActionState, useRef } from "react";
import { setResultDeck } from "@/app/actions/decks";
import type { ActionState } from "@/app/actions/state";

export type DeckOption = { id: number; label: string };

/** Escolha do deck de um dia: salva assim que o jogador troca a opção. */
export function DeckPicker({ resultId, value, options }: { resultId: number; value: number | null; options: DeckOption[] }) {
  const [state, action, pending] = useActionState(setResultDeck, {} as ActionState);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={action} className="mj-pick">
      <input type="hidden" name="resultId" value={resultId} />
      <select
        name="deckVersionId"
        defaultValue={value ?? ""}
        aria-label="Deck jogado"
        className={value ? "" : "missing"}
        onChange={() => startTransition(() => action(new FormData(form.current!)))}
      >
        <option value="">Escolha o deck…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.label}</option>
        ))}
      </select>
      <span className={`mj-status ${state.error ? "err" : ""}`} aria-live="polite">
        {pending ? "Salvando…" : state.error ? state.error : state.message ? "Salvo ✓" : ""}
      </span>
    </form>
  );
}
