"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { sendWhisper } from "@/app/actions/whispers";
import type { ActionState } from "@/app/actions/state";

/** Caixa de mensagem: Enter envia, Shift+Enter quebra a linha. */
export function WhisperForm({ threadId }: { threadId: number }) {
  const [state, action, pending] = useActionState(sendWhisper, {} as ActionState);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.message) form.current?.reset();
    window.scrollTo({ top: document.body.scrollHeight });
  }, [state]);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.current?.requestSubmit();
    }
  };
  return (
    <form ref={form} onSubmit={submit} className="ss-form">
      <input type="hidden" name="threadId" value={threadId} />
      <textarea name="body" rows={2} maxLength={2000} placeholder="Escreva um sussurro" onKeyDown={onKey} autoFocus />
      <button type="submit" disabled={pending}>Enviar</button>
      {state.error && <p className="msg error">{state.error}</p>}
    </form>
  );
}
