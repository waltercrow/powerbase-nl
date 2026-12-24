"use client";

import { useState, type FormEvent } from "react";
import { changeAuthenticator, changePassword, createPassword, startAuthenticator } from "@/app/actions/password";
import type { AccessResult } from "@/app/actions/state";
import { passwordRules } from "@/lib/password";

type Setup = { secret: string; uri: string; svg: string; token: string };
type Run = (action: () => Promise<AccessResult>, done?: () => void) => void;

function NewPassword({ username, personal }: { username: string; personal: string[] }) {
  const [value, setValue] = useState("");
  return (
    <>
      <input type="hidden" name="username" autoComplete="username" value={username} readOnly />
      <label>Nova senha<input name="password" type="password" autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} maxLength={128} required /></label>
      <ul className="pw-rules">
        {passwordRules(value, personal).map((r) => <li key={r.label} className={value && r.ok ? "ok" : ""}>{value && r.ok ? "✓" : "○"} {r.label}</li>)}
      </ul>
      <label>Repita a senha<input name="again" type="password" autoComplete="new-password" maxLength={128} required /></label>
    </>
  );
}

function Authenticator({ setup }: { setup: Setup }) {
  return (
    <div className="pw-auth">
      <p>Vincule um aplicativo autenticador, como Google Authenticator, Microsoft Authenticator, Authy, Bitwarden ou 1Password.</p>
      <div className="ckq-code" role="img" aria-label="QR code para o aplicativo autenticador" dangerouslySetInnerHTML={{ __html: setup.svg }} />
      <p>Leia o QR code pelo aplicativo. Está no celular? <a href={setup.uri}>Abrir no autenticador</a> ou digite esta chave nele:</p>
      <code>{setup.secret.match(/.{1,4}/g)!.join(" ")}</code>
      <label>Código de 6 números que apareceu<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" required /></label>
    </div>
  );
}

/** Senha própria do jogador com autenticador: criar, trocar a senha e trocar o autenticador. */
export function PasswordPanel({ has, username, personal, busy, run }: { has: boolean; username: string; personal: string[]; busy: boolean; run: Run }) {
  const [mode, setMode] = useState<"" | "create" | "password" | "authenticator">("");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [saved, setSaved] = useState("");

  const open = (next: "create" | "authenticator") =>
    run(async () => {
      setSaved("");
      const res = await startAuthenticator();
      if (res.setup) {
        setSetup(res.setup);
        setMode(next);
      }
      return res;
    });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (k: string) => String(data.get(k) ?? "");
    const finish = (text: string) => () => {
      setMode("");
      setSetup(null);
      setSaved(text);
    };
    if (mode === "create") run(() => createPassword({ password: get("password"), again: get("again"), code: get("code"), token: setup!.token }), finish("Senha criada e autenticador vinculado."));
    if (mode === "password") run(() => changePassword(get("password"), get("again")), finish("Senha trocada. Os outros aparelhos foram desconectados."));
    if (mode === "authenticator") run(() => changeAuthenticator(setup!.token, get("code")), finish("Autenticador trocado. Os outros aparelhos foram desconectados."));
  }

  return (
    <section className="panel" id="senha">
      <h3>Senha com autenticador</h3>
      {saved && <p className="msg ok" aria-live="polite">{saved}</p>}
      {mode === "" && (
        <>
          <p>{has ? `Sua senha está ativa. Para entrar, use “${username}”, a senha e o código do autenticador.` : "Prefere senha? Escolha a sua e vincule um aplicativo autenticador. Dá para trocar os dois quando quiser."}</p>
          <div className="pk-actions">
            {has ? (
              <>
                <button type="button" className="secondary" disabled={busy} onClick={() => { setSaved(""); setMode("password"); }}>Trocar senha</button>
                <button type="button" className="secondary" disabled={busy} onClick={() => open("authenticator")}>Trocar autenticador</button>
              </>
            ) : (
              <button type="button" className="secondary" disabled={busy} onClick={() => open("create")}>Criar minha senha</button>
            )}
          </div>
        </>
      )}
      {mode !== "" && (
        <form onSubmit={submit} className="pw-form">
          {mode !== "authenticator" && <NewPassword username={username} personal={personal} />}
          {mode !== "password" && setup && <Authenticator setup={setup} />}
          <div className="pk-actions">
            <button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar"}</button>
            <button type="button" className="secondary" onClick={() => { setMode(""); setSetup(null); }}>Cancelar</button>
          </div>
        </form>
      )}
    </section>
  );
}
