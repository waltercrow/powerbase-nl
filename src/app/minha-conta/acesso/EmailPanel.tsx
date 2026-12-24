"use client";

import { useState, type FormEvent } from "react";
import { startEmail } from "@/app/actions/password";
import { saveRecoveryEmail } from "@/app/actions/recover";
import type { AccessResult } from "@/app/actions/state";

/** E-mail de recuperação: com ele, o jogador volta para a conta sozinho se perder tudo. */
export function EmailPanel({ current, organizer, busy, run }: { current: string | null; organizer: boolean; busy: boolean; run: (action: () => Promise<AccessResult>, done?: () => void) => void }) {
  const [open, setOpen] = useState(!current);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [saved, setSaved] = useState(false);

  const send = () =>
    run(async () => {
      const res = await startEmail(email);
      if (res.sentTo) setSentTo(res.sentTo);
      return res;
    });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "");
    if (!sentTo) return send();
    run(() => saveRecoveryEmail(code), () => { setSaved(true); setOpen(false); setSentTo(""); setEmail(""); });
  }

  return (
    <section className="panel" id="email">
      <h3>E-mail de recuperação</h3>
      {saved && <p className="msg ok" aria-live="polite">E-mail salvo.</p>}
      <p>
        {current ? `Cadastrado: ${current}. ` : "Cadastre o seu e-mail. "}
        {organizer
          ? "Ele recebe os avisos de segurança. Como sua conta é de organizador, a recuperação pede um código de recuperação."
          : "Se trocar de aparelho ou esquecer a senha, você recupera o acesso sozinho por ele."}
      </p>
      {open ? (
        <form onSubmit={submit} className="pw-form">
          <label>Seu e-mail<input name="email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setSentTo(""); }} maxLength={200} required /></label>
          {sentTo && <label>Código enviado para {sentTo}<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" required /></label>}
          <div className="pk-actions">
            <button type="submit" disabled={busy}>{busy ? "Aguarde…" : sentTo ? "Salvar e-mail" : "Mandar código"}</button>
            {sentTo && <button type="button" className="secondary" disabled={busy} onClick={send}>Mandar outro código</button>}
          </div>
        </form>
      ) : (
        <button type="button" className="secondary" onClick={() => { setSaved(false); setOpen(true); }}>Trocar e-mail</button>
      )}
    </section>
  );
}
