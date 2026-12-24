"use client";

import { useState, type FormEvent } from "react";
import { connectSiteMail } from "@/app/actions/siteMail";
import type { AccessResult } from "@/app/actions/state";

/** Só para organizadores: liga a conta Gmail que manda os códigos de todo mundo. */
export function SiteMailPanel({ current, busy, run }: { current: string | null; busy: boolean; run: (action: () => Promise<AccessResult>, done?: () => void) => void }) {
  const [open, setOpen] = useState(!current);
  const [saved, setSaved] = useState(false);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    run(() => connectSiteMail(String(data.get("gmail") ?? ""), String(data.get("appPassword") ?? "")), () => { setSaved(true); setOpen(false); });
  }

  return (
    <section className="panel" id="email-do-site">
      <h3>E-mail do site</h3>
      {saved && <p className="msg ok" aria-live="polite">Ligado. O e-mail de teste foi enviado.</p>}
      <p>
        {current
          ? `Ligado por ${current}. Os jogadores já recuperam o acesso sozinhos.`
          : "Ligue uma conta Gmail para o site mandar os códigos. Com ela, cada jogador recupera o próprio acesso."}
      </p>
      {open ? (
        <>
          <ol className="site-mail-steps">
            <li>Use uma conta Gmail criada só para o site, com a <a href="https://myaccount.google.com/signinoptions/two-step-verification" target="_blank" rel="noreferrer">verificação em duas etapas</a> ligada.</li>
            <li>Nessa conta, gere uma <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">senha de app</a> e copie as 16 letras.</li>
            <li>Preencha abaixo. O site manda um e-mail de teste e só salva se ele sair.</li>
          </ol>
          <form onSubmit={submit} className="pw-form">
            <label>Gmail do site<input name="gmail" type="email" autoComplete="off" maxLength={200} required /></label>
            <label>Senha de app<input name="appPassword" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={40} required /></label>
            <div className="pk-actions">
              <button type="submit" disabled={busy}>{busy ? "Testando…" : "Testar e ligar"}</button>
              {current && <button type="button" className="secondary" onClick={() => setOpen(false)}>Cancelar</button>}
            </div>
          </form>
        </>
      ) : (
        <button type="button" className="secondary" onClick={() => { setSaved(false); setOpen(true); }}>Trocar conta</button>
      )}
    </section>
  );
}
