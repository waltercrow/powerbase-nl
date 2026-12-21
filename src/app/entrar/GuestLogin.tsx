"use client";

import { useState } from "react";
import { loginWithCode } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";

/** Cartão "Entrar como convidado": o campo do código aparece ao clicar em "Tenho um código". */
export function GuestLogin({ title, hint, startOpen }: { title: string; hint: string; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className="guest">
      <div className="guest-head">
        <div>
          <strong>{title}</strong>
          <span>{hint}</span>
        </div>
        {!open && (
          <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>
            Tenho um código
          </button>
        )}
      </div>
      {open && (
        <ActionForm action={loginWithCode} submitLabel="Entrar">
          <label>
            Código de acesso
            <input name="code" autoComplete="one-time-code" placeholder="XXXXX-XXXXX" required autoFocus={!startOpen} />
          </label>
          <label className="remember">
            <input type="checkbox" name="remember" defaultChecked /> Lembrar este aparelho
          </label>
        </ActionForm>
      )}
    </div>
  );
}
