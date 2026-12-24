"use client";

import { useState, type FormEvent } from "react";
import { passwordLogin } from "@/app/actions/password";
import type { AccessResult } from "@/app/actions/state";

/** Entrar com a senha escolhida pelo jogador; depois dela, o código do e-mail ou do autenticador. */
export function PasswordLogin({ back }: { back: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [login, setLogin] = useState({ user: "", password: "" });
  const [asked, setAsked] = useState<AccessResult | null>(null);

  async function send(code: string) {
    setBusy(true);
    setError("");
    const res = await passwordLogin(login.user, login.password, code).catch((): AccessResult => ({ error: "Sem conexão com o site. Tente de novo." }));
    if (res.ok) {
      window.location.assign(back || "/meus-jogos");
      return;
    }
    if (res.need) setAsked(res);
    setError(res.error ?? "");
    setBusy(false);
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send(asked ? String(new FormData(e.currentTarget).get("totp") ?? "") : "");
  }

  return (
    <div className="guest pw-login">
      <div className="guest-head">
        <div>
          <strong>Senha antiga do site</strong>
          <span>Com o VEKN ID ou o nome, e um código</span>
        </div>
        {!open && <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>Usar senha</button>}
      </div>
      {open && (
        <form onSubmit={submit}>
          {!asked ? (
            <>
              <label>VEKN ID ou nome no site<input name="username" autoComplete="username" autoCapitalize="none" value={login.user} onChange={(e) => setLogin({ ...login, user: e.target.value })} required autoFocus /></label>
              <label>Senha<input name="password" type="password" autoComplete="current-password" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} required /></label>
            </>
          ) : (
            <label>
              {asked.need === "email" ? "Código que mandamos por e-mail" : "Código do autenticador"}
              <input name="totp" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" required autoFocus />
            </label>
          )}
          {asked?.need === "email" && <p className="note">Enviado para {asked.sentTo}. Vale por 10 minutos. Se não chegar, veja no spam.</p>}
          <div className="form-actions"><button type="submit" disabled={busy}>{busy ? "Conferindo…" : asked ? "Entrar" : "Continuar"}</button></div>
          {asked && (
            <p className="note">
              {asked.need === "email" && <button type="button" className="linklike" disabled={busy} onClick={() => void send("")}>Mandar outro código</button>}{" "}
              <button type="button" className="linklike" onClick={() => { setAsked(null); setError(""); }}>Voltar</button>
            </p>
          )}
          {error && <p className="msg error" role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}
