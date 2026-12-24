"use client";

import { useState, type FormEvent } from "react";
import { askRecoveryCode, recoverAccess, requestAccess, type RecoverResult } from "@/app/actions/recover";

export function RecoverAccess() {
  const [step, setStep] = useState<"email" | "code" | "who" | "done">("email");
  const [email, setEmail] = useState("");
  const [found, setFound] = useState<RecoverResult | null>(null);
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    await action().catch(() => setError("Sem conexão com o site. Tente de novo."));
    setBusy(false);
  }
  const send = () =>
    run(async () => {
      const res = await askRecoveryCode(email);
      if (res.ok) setStep("code");
      else setError(res.error ?? "Não deu para mandar o código.");
    });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (step === "email") return void send();
    if (step === "code") {
      return void run(async () => {
        const res = await recoverAccess(email, String(data.get("code") ?? ""));
        if (res.ok) return window.location.assign("/minha-conta/acesso");
        if (!res.token) return setError(res.error ?? "Não deu para conferir o código.");
        setFound(res);
        setStep("who");
      });
    }
    return void run(async () => {
      const res = await requestAccess(found!.token!, who === "novo" ? null : Number(who), String(data.get("name") ?? ""));
      if (res.ok) setStep("done");
      else setError(res.error ?? "Não deu para mandar o pedido.");
    });
  }

  if (step === "done") {
    return (
      <section className="panel" aria-live="polite">
        <h3>Pedido enviado</h3>
        <p>O organizador só confere se é você, uma única vez. Quando ele liberar, avisamos em {email}. Daí em diante, você recupera o acesso sozinho por esse e-mail.</p>
      </section>
    );
  }
  return (
    <section className="panel">
      <form onSubmit={submit} className="pw-form">
        {step === "email" && <label>Seu e-mail<input name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} required autoFocus /></label>}
        {step === "code" && (
          <>
            <label>Código enviado para {email}<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" required autoFocus /></label>
            <p className="faint">Vale por 10 minutos. Se não chegar, veja no spam.</p>
          </>
        )}
        {step === "who" && (
          <>
            <p>E-mail confirmado. Ele ainda não está em nenhuma conta, então diga quem é você:</p>
            <label>
              Jogador
              <select value={who} onChange={(e) => setWho(e.target.value)} required>
                <option value="" disabled>Escolha</option>
                <option value="novo">Sou novo no grupo</option>
                {found?.players?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            {who === "novo" && <label>Nome e sobrenome<input name="name" autoComplete="name" minLength={2} maxLength={40} required /></label>}
          </>
        )}
        {error && <p className="msg error" role="alert">{error}</p>}
        <div className="pk-actions">
          <button type="submit" disabled={busy}>{busy ? "Aguarde…" : step === "email" ? "Mandar código" : step === "code" ? "Confirmar" : "Pedir acesso"}</button>
          {step === "code" && <button type="button" className="secondary" disabled={busy} onClick={() => void send()}>Mandar outro código</button>}
          {step === "code" && <button type="button" className="linklike" onClick={() => { setStep("email"); setError(""); }}>Trocar e-mail</button>}
        </div>
      </form>
    </section>
  );
}
