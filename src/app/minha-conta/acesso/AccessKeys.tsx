"use client";

import { useEffect, useState, type FormEvent } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { newRecoveryCodes, passkeyConfirm, passkeyConfirmOptions, passkeyCreate, passkeyCreateOptions, removePasskey } from "@/app/actions/passkeys";
import { passwordConfirm } from "@/app/actions/password";
import { firebaseConfig } from "@/lib/firebaseConfig";
import type { AccessResult as Result, SecondFactor } from "@/app/actions/state";
import { EmailPanel } from "./EmailPanel";
import { GooglePanel } from "./GooglePanel";
import { PasswordPanel } from "./PasswordPanel";

type Action = () => Promise<Result>;
type Key = { id: string; label: string; created: string; used: string | null };

async function create(): Promise<Result> {
  const start = await passkeyCreateOptions();
  if (!start.options) return start;
  return passkeyCreate(await startRegistration({ optionsJSON: start.options }));
}

function explain(e: unknown) {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError") return "O pedido foi cancelado ou demorou demais. Tente de novo.";
  if (name === "InvalidStateError") return "Este aparelho já tem uma chave da sua conta.";
  return "O aparelho não conseguiu usar a chave de acesso. Confira se ele tem bloqueio de tela (PIN, digital ou rosto) e tente de novo.";
}

export function AccessKeys({ keys, codesLeft, factor, mail, google, email, organizer, username, personal }: { keys: Key[]; codesLeft: number; factor: SecondFactor | null; mail: boolean; google: boolean; email: string | null; organizer: boolean; username: string; personal: string[] }) {
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  // Ação à espera de a pessoa confirmar quem é com a senha.
  const [waiting, setWaiting] = useState<{ action: Action; done?: () => void } | null>(null);
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);
  // Senha já conferida na confirmação: falta o código do segundo fator.
  const [asked, setAsked] = useState<Result | null>(null);
  // Erro, confirmação e códigos aparecem no topo; no celular, o botão que os causou fica bem mais embaixo.
  useEffect(() => {
    if (error || codes || waiting) window.scrollTo({ top: 0 });
  }, [error, codes, waiting]);

  async function run(action: Action, done?: () => void) {
    setBusy(true);
    setError("");
    try {
      let res = await action();
      if (res.confirm && factor) {
        setAsked(null);
        setWaiting({ action, done });
        setBusy(false);
        return;
      }
      if (res.confirm) {
        // Login antigo: o aparelho confirma quem é e a ação segue.
        res = await passkeyConfirm(await startAuthentication({ optionsJSON: await passkeyConfirmOptions() }));
        if (res.ok) res = await action();
      }
      if (res.error) setError(res.error);
      if (res.codes) {
        setCodes(res.codes);
        setCopied(false);
      }
      if (res.ok) {
        setRemoving(null);
        done?.();
      }
    } catch (e) {
      setError(explain(e));
    }
    setBusy(false);
  }

  async function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    const res = await passwordConfirm(String(data.get("password") ?? ""), String(data.get("code") ?? "")).catch((): Result => ({ error: "Sem conexão com o site. Tente de novo." }));
    if (res.need) {
      setAsked(res);
      setBusy(false);
      return;
    }
    if (!res.ok) {
      setError(res.error ?? "Não deu para confirmar.");
      setBusy(false);
      return;
    }
    const next = waiting!;
    setWaiting(null);
    await run(next.action, next.done);
  }

  const file = codes ? `data:text/plain;charset=utf-8,${encodeURIComponent(`Powerbase NL: códigos de recuperação\nCada um funciona uma vez.\n\n${codes.join("\n")}\n`)}` : "";

  return (
    <>
      {error && <p className="msg error" role="alert">{error}</p>}

      {waiting && (
        <section className="panel pk-confirm">
          <h3>Confirme que é você</h3>
          <form onSubmit={confirm} className="pw-form">
            <label>Senha atual<input name="password" type="password" autoComplete="current-password" required autoFocus readOnly={asked != null} /></label>
            {asked && <label>{asked.need === "email" ? `Código enviado para ${asked.sentTo}` : "Código do autenticador"}<input name="code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" required /></label>}
            <div className="pk-actions">
              <button type="submit" disabled={busy}>{busy ? "Conferindo…" : asked ? "Confirmar" : "Continuar"}</button>
              <button type="button" className="secondary" onClick={() => setWaiting(null)}>Cancelar</button>
            </div>
          </form>
        </section>
      )}

      {codes && (
        <section className="panel pk-codes" aria-live="polite">
          <h3>Guarde seus códigos de recuperação</h3>
          <p>Se perder o aparelho, digite um deles na tela de entrar. Cada código funciona uma vez e eles não aparecem de novo.</p>
          <ul>{codes.map((c) => <li key={c}>{c}</li>)}</ul>
          <div className="pk-actions">
            <button type="button" onClick={() => navigator.clipboard.writeText(codes.join("\n")).then(() => setCopied(true))}>{copied ? "Copiados" : "Copiar"}</button>
            <a className="btn-ghost" href={file} download="powerbase-codigos.txt">Baixar</a>
            <button type="button" className="secondary" onClick={() => setCodes(null)}>Já guardei</button>
          </div>
        </section>
      )}

      <section className="panel">
        <h3>Chave de acesso</h3>
        {keys.length === 0 ? (
          <p>
            {factor ? "Crie uma chave para entrar com a digital, o rosto ou o PIN deste aparelho." : "É o jeito mais simples: você entra com a digital, o rosto ou o PIN deste aparelho. O código do organizador deixa de valer e você recebe 8 códigos de recuperação."}
          </p>
        ) : (
          <ul className="pk-list">
            {keys.map((k) => (
              <li key={k.id}>
                <div>
                  <strong>{k.label}</strong>
                  <small className="faint">Criada em {k.created}{k.used ? ` · usada em ${k.used}` : ""}</small>
                </div>
                {removing === k.id ? (
                  <div className="pk-actions">
                    <button type="button" className="danger" disabled={busy} onClick={() => run(() => removePasskey(k.id))}>Remover</button>
                    <button type="button" className="secondary" onClick={() => setRemoving(null)}>Cancelar</button>
                  </div>
                ) : (
                  <button type="button" className="linklike" onClick={() => setRemoving(k.id)} aria-label={`Remover ${k.label}`}>Remover</button>
                )}
              </li>
            ))}
          </ul>
        )}
        {supported ? (
          <button type="button" className={keys.length ? "secondary" : ""} disabled={busy} onClick={() => run(create)}>
            {busy ? "Aguardando o aparelho…" : keys.length ? "Adicionar outra chave" : "Criar chave de acesso"}
          </button>
        ) : (
          <p className="msg warn">Este navegador não cria chave de acesso. Se você abriu pelo WhatsApp ou Instagram, escolha “Abrir no navegador” no menu e entre de novo.</p>
        )}
      </section>

      <PasswordPanel factor={factor} mail={mail} username={username} personal={personal} busy={busy} run={run} />

      {firebaseConfig && <GooglePanel linked={google ? email : null} organizer={organizer} busy={busy} run={run} />}

      {mail && <EmailPanel current={email} organizer={organizer} busy={busy} run={run} />}

      {(keys.length > 0 || factor) && !codes && (
        <section className="panel">
          <h3>Códigos de recuperação</h3>
          <p>{codesLeft === 0 ? "Você não tem mais nenhum. Gere novos agora." : `${codesLeft === 1 ? "Resta 1 código" : `Restam ${codesLeft} códigos`}. Gerar novos cancela os antigos.`}</p>
          <button type="button" className="secondary" disabled={busy} onClick={() => run(newRecoveryCodes)}>Gerar novos códigos</button>
        </section>
      )}
    </>
  );
}
