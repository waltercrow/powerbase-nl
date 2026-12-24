"use client";

import { useEffect, useState } from "react";
import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import { passkeyLogin, passkeyLoginOptions } from "@/app/actions/passkeys";

/** Entrar com a chave de acesso: digital, rosto ou PIN do aparelho. */
export function PasskeyLogin({ back }: { back: string }) {
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);

  async function enter() {
    setBusy(true);
    setError("");
    try {
      const response = await startAuthentication({ optionsJSON: await passkeyLoginOptions() });
      const res = await passkeyLogin(response);
      if (res.ok) {
        window.location.assign(back || "/meus-jogos");
        return;
      }
      setError(res.error ?? "Não foi possível entrar.");
    } catch (e) {
      setError(
        e instanceof Error && e.name === "NotAllowedError"
          ? "Não encontramos sua chave neste aparelho, ou o pedido foi cancelado. Você também pode entrar com um código."
          : "Não deu para usar a chave de acesso agora. Tente de novo ou entre com um código.",
      );
    }
    setBusy(false);
  }

  if (!supported) {
    return <p className="note">Este navegador não usa chave de acesso. Se você abriu pelo WhatsApp ou Instagram, escolha “Abrir no navegador” no menu.</p>;
  }
  return (
    <div className="guest">
      <div className="guest-head">
        <div>
          <strong>Chave de acesso</strong>
          <span>A digital, o rosto ou o PIN do aparelho</span>
        </div>
        <button type="button" className="btn-ghost" onClick={enter} disabled={busy}>{busy ? "Aguarde…" : "Usar chave"}</button>
      </div>
      {error && <p className="msg error" role="alert">{error}</p>}
    </div>
  );
}
