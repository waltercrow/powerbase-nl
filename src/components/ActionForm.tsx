"use client";

import { startTransition, useActionState, useEffect, type FormEvent, type ReactNode } from "react";
import type { ActionState } from "@/app/actions/state";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  submitLabel: string;
  className?: string;
  /** Chamado quando a ação termina com sucesso (mensagem de ok). */
  onDone?: () => void;
};

export function ActionForm({ action, children, submitLabel, className, onDone }: Props) {
  const [state, formAction, pending] = useActionState(action, {} as ActionState);
  useEffect(() => {
    if (state.message && !state.error) onDone?.();
  }, [state, onDone]);
  // Envia sem o reset automático do React 19: em caso de erro, o que foi digitado continua no formulário.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  };
  return (
    <form action={formAction} onSubmit={onSubmit} className={className}>
      {children}
      <div className="form-actions">
        <button type="submit" disabled={pending}>
          {pending ? "Enviando..." : submitLabel}
        </button>
      </div>
      {state.error && (
        <p className="msg error" role="alert">
          {state.error}
        </p>
      )}
      {state.errors && state.errors.length > 0 && (
        <ul className="msg error" role="alert">
          {state.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {state.message && (
        <p className="msg ok" aria-live="polite">
          {state.message}
        </p>
      )}
      {state.warnings && state.warnings.length > 0 && (
        <ul className="msg warn">
          {state.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {state.code && (
        <p className="msg code">
          Código de acesso: <strong>{state.code}</strong>
          <br />
          <small>Anote e passe ao jogador. Ele não aparece de novo; se perder, gere outro.</small>
        </p>
      )}
      {state.link && (
        <p className="msg code link-out">
          <input readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} aria-label="Link" />
          <button type="button" className="secondary" onClick={() => navigator.clipboard.writeText(state.link!)}>Copiar</button>
        </p>
      )}
    </form>
  );
}
