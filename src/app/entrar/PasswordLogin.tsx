"use client";

import { useState, type FormEvent } from "react";
import { passwordLogin } from "@/app/actions/password";

/** Entrar com a senha escolhida pelo jogador e o código do aplicativo autenticador. */
export function PasswordLogin({ back }: { back: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (k: string) => String(data.get(k) ?? "");
    setBusy(true);
    setError("");
    const res = await passwordLogin(get("username"), get("password"), get("totp")).catch(() => ({ ok: undefined, error: "Sem conexão com o site. Tente de novo." }));
    if (res.ok) {
      window.location.assign(back || "/meus-jogos");
      return;
    }
    setError(res.error ?? "Não foi possível entrar.");
    setBusy(false);
  }

  return (
    <div className="guest pw-login">
      <div className="guest-head">
        <div>
          <strong>Entrar com senha</strong>
          <span>A sua senha e o código do autenticador</span>
        </div>
        {!open && <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>Usar senha</button>}
      </div>
      {open && (
        <form onSubmit={submit}>
          <label>VEKN ID ou nome no site<input name="username" autoComplete="username" autoCapitalize="none" required autoFocus /></label>
          <label>Senha<input name="password" type="password" autoComplete="current-password" required /></label>
          <label>Código do autenticador<input name="totp" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" required /></label>
          <div className="form-actions"><button type="submit" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button></div>
          {error && <p className="msg error" role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}
