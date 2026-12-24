"use client";

import { startTransition, useActionState } from "react";
import { decideAccess } from "@/app/actions/recover";
import type { ActionState } from "@/app/actions/state";

export type AccessRequestRow = { id: number; name: string; email: string | null; matchCode: string | null; isNew: boolean; hasAccess: boolean; when: string };

/** Pedidos de quem já confirmou o e-mail: o organizador só diz se é a pessoa certa. */
export function AccessRequests({ rows }: { rows: AccessRequestRow[] }) {
  const [state, run, pending] = useActionState(decideAccess, {} as ActionState);
  if (!rows.length && !state.message && !state.error) return null;
  const decide = (id: number, decision: string) => {
    const fd = new FormData();
    fd.set("id", String(id));
    fd.set("decision", decision);
    startTransition(() => run(fd));
  };
  return (
    <section className="panel pk-requests" id="pedidos">
      <h3>Pedidos de acesso</h3>
      {rows.length > 0 && <p className="faint">Libere só se for mesmo a pessoa: quem você liberar entra nessa conta. No pedido com número, confira com ela o número que aparece na tela.</p>}
      <ul className="pk-list">
        {rows.map((r) => (
          <li key={r.id}>
            <div>
              <strong>{r.name}{r.isNew ? " (novo no grupo)" : ""}</strong>
              <small className="faint">{r.email ? `E-mail confirmado: ${r.email}` : `Número ${r.matchCode}`} · {r.when}</small>
              {r.hasAccess && <small className="danger">Esse jogador já tem e-mail, chave ou senha. Confirme com ele por outro meio antes de liberar.</small>}
            </div>
            <div className="pk-actions">
              <button type="button" disabled={pending} onClick={() => decide(r.id, "aprovar")}>Liberar</button>
              <button type="button" className="secondary" disabled={pending} onClick={() => decide(r.id, "recusar")}>Recusar</button>
            </div>
          </li>
        ))}
      </ul>
      {state.error && <p className="msg error" role="alert">{state.error}</p>}
      {state.message && <p className="msg ok" aria-live="polite">{state.message}</p>}
    </section>
  );
}
