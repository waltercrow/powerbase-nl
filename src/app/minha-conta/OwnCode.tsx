"use client";

import { useActionState, useState } from "react";
import { regenerateOwnCode } from "@/app/actions/players";
import type { ActionState } from "@/app/actions/state";
import { Modal } from "@/components/Modal";

/** Gerar um código de acesso novo, com confirmação. O código aparece uma vez só. */
export function OwnCode() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(regenerateOwnCode, {});

  const copy = async () => {
    if (!state.code) return;
    await navigator.clipboard.writeText(state.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      {state.code ? (
        <div className="mc-newcode">
          <p className="faint">Seu código novo. Anote agora: ele não aparece de novo.</p>
          <div className="mc-code">
            <strong>{state.code}</strong>
            <button type="button" className="secondary" onClick={copy}>{copied ? "Copiado ✓" : "Copiar"}</button>
          </div>
          <p className="ok-inline">{state.message}</p>
        </div>
      ) : (
        <button type="button" className="secondary" onClick={() => setOpen(true)}>Gerar código novo</button>
      )}
      {state.error && <p className="error">{state.error}</p>}
      <Modal open={open && !state.code} onClose={() => setOpen(false)} title="Gerar um código novo?">
        <form action={action}>
          <p>O código que você usa hoje deixa de valer na hora. Você continua conectado neste aparelho, mas nos outros vai precisar entrar com o código novo.</p>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={() => setOpen(false)}>Cancelar</button>
            <button type="submit" disabled={pending}>{pending ? "Gerando..." : "Gerar código"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
