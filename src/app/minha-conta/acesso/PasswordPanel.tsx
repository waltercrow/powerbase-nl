"use client";

import { useState, type FormEvent } from "react";
import { changeFactor, changePassword, createPassword, startAuthenticator, startEmail } from "@/app/actions/password";
import type { AccessResult, SecondFactor } from "@/app/actions/state";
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

function CodeField({ label }: { label: string }) {
  return <label>{label}<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" required /></label>;
}

function Authenticator({ setup }: { setup: Setup }) {
  return (
    <div className="pw-auth">
      <p>Abra um aplicativo autenticador, como Google Authenticator, Microsoft Authenticator ou Authy, e leia o QR code.</p>
      <div className="ckq-code" role="img" aria-label="QR code para o aplicativo autenticador" dangerouslySetInnerHTML={{ __html: setup.svg }} />
      <p>Está no celular? <a href={setup.uri}>Abrir no autenticador</a> ou digite esta chave nele:</p>
      <code>{setup.secret.match(/.{1,4}/g)!.join(" ")}</code>
      <CodeField label="Código de 6 números que apareceu" />
    </div>
  );
}

/** Senha própria do jogador: criar, trocar a senha e trocar o segundo fator (e-mail ou autenticador). */
export function PasswordPanel({ factor, mail, username, personal, busy, run }: { factor: SecondFactor | null; mail: boolean; username: string; personal: string[]; busy: boolean; run: Run }) {
  const [mode, setMode] = useState<"" | "create" | "password" | "factor">("");
  const [kind, setKind] = useState<SecondFactor | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [saved, setSaved] = useState("");

  const reset = () => {
    setMode("");
    setKind(null);
    setSetup(null);
    setSentTo("");
  };
  const open = (next: "create" | "password" | "factor") => {
    reset();
    setSaved("");
    setMode(next);
    if (next !== "password" && !mail) chooseApp();
  };
  const chooseApp = () =>
    run(async () => {
      const res = await startAuthenticator();
      if (res.setup) {
        setSetup(res.setup);
        setKind("app");
      }
      return res;
    });
  const sendCode = () =>
    run(async () => {
      const res = await startEmail(email);
      if (res.sentTo) setSentTo(res.sentTo);
      return res;
    });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (k: string) => String(data.get(k) ?? "");
    const finish = (text: string) => () => {
      reset();
      setSaved(text);
    };
    if (mode === "password") return run(() => changePassword(get("password"), get("again")), finish("Senha trocada. Os outros aparelhos foram desconectados."));
    if (kind === "email" && !sentTo) return sendCode();
    const chosen = { kind: kind!, code: get("code"), token: setup?.token };
    if (mode === "create") run(() => createPassword({ password: get("password"), again: get("again"), factor: chosen }), finish("Senha criada."));
    if (mode === "factor") run(() => changeFactor(chosen), finish("Segundo fator trocado. Os outros aparelhos foram desconectados."));
  }

  const ready = mode === "password" || kind === "email" || (kind === "app" && setup);
  return (
    <section className="panel" id="senha">
      <h3>Senha com segundo fator</h3>
      {saved && <p className="msg ok" aria-live="polite">{saved}</p>}
      {mode === "" ? (
        <>
          <p>
            {factor
              ? `Sua senha está ativa. Para entrar, use “${username}”, a senha e o código ${factor === "email" ? "que chega no seu e-mail" : "do autenticador"}.`
              : `Prefere senha? Escolha a sua e confirme com ${mail ? "um código por e-mail ou um aplicativo autenticador" : "um aplicativo autenticador"}. Dá para trocar quando quiser.`}
          </p>
          <div className="pk-actions">
            {factor ? (
              <>
                <button type="button" className="secondary" disabled={busy} onClick={() => open("password")}>Trocar senha</button>
                <button type="button" className="secondary" disabled={busy} onClick={() => open("factor")}>{mail ? "Trocar segundo fator" : "Trocar autenticador"}</button>
              </>
            ) : (
              <button type="button" className="secondary" disabled={busy} onClick={() => open("create")}>Criar minha senha</button>
            )}
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="pw-form">
          {mode !== "factor" && <NewPassword username={username} personal={personal} />}
          {mode !== "password" && mail && (
            <fieldset className="pw-factor">
              <legend>Como confirmar que é você</legend>
              <label><input type="radio" name="factor" checked={kind === "email"} onChange={() => setKind("email")} /> Código por e-mail</label>
              <label><input type="radio" name="factor" checked={kind === "app"} onChange={() => (setup ? setKind("app") : chooseApp())} /> Aplicativo autenticador (mais seguro)</label>
            </fieldset>
          )}
          {mode !== "password" && kind === "email" && (
            <>
              <label>Seu e-mail<input name="email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setSentTo(""); }} maxLength={200} required /></label>
              {sentTo && <CodeField label={`Código enviado para ${sentTo}`} />}
              {sentTo && <button type="button" className="linklike" disabled={busy} onClick={sendCode}>Mandar outro código</button>}
            </>
          )}
          {mode !== "password" && kind === "app" && setup && <Authenticator setup={setup} />}
          <div className="pk-actions">
            {ready && <button type="submit" disabled={busy}>{busy ? "Aguarde…" : mode !== "password" && kind === "email" && !sentTo ? "Mandar código" : "Salvar"}</button>}
            <button type="button" className="secondary" onClick={reset}>Cancelar</button>
          </div>
        </form>
      )}
    </section>
  );
}
