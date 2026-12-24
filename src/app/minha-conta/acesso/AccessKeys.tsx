"use client";

import { useEffect, useState } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { newRecoveryCodes, passkeyConfirm, passkeyConfirmOptions, passkeyCreate, passkeyCreateOptions, removePasskey } from "@/app/actions/passkeys";

type Key = { id: string; label: string; created: string; used: string | null };
type Result = { ok?: true; error?: string; confirm?: true; codes?: string[] };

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

export function AccessKeys({ keys, codesLeft }: { keys: Key[]; codesLeft: number }) {
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);

  async function run(action: () => Promise<Result>) {
    setBusy(true);
    setError("");
    try {
      let res = await action();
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
      if (res.ok) setRemoving(null);
    } catch (e) {
      setError(explain(e));
    }
    setBusy(false);
  }

  const file = codes ? `data:text/plain;charset=utf-8,${encodeURIComponent(`Powerbase NL: códigos de recuperação\nCada um funciona uma vez.\n\n${codes.join("\n")}\n`)}` : "";

  return (
    <>
      {error && <p className="msg error" role="alert">{error}</p>}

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
        <h3>Suas chaves</h3>
        {keys.length === 0 ? (
          <p>
            Crie uma chave neste aparelho. Seu código de acesso atual deixa de valer, e você recebe 8 códigos de recuperação para guardar.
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

      {keys.length > 0 && !codes && (
        <section className="panel">
          <h3>Códigos de recuperação</h3>
          <p>{codesLeft === 0 ? "Você não tem mais nenhum. Gere novos agora." : `${codesLeft === 1 ? "Resta 1 código" : `Restam ${codesLeft} códigos`}. Gerar novos cancela os antigos.`}</p>
          <button type="button" className="secondary" disabled={busy} onClick={() => run(newRecoveryCodes)}>Gerar novos códigos</button>
        </section>
      )}
    </>
  );
}
