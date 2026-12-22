"use client";

import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription } from "@/app/actions/push";

function toKey(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Chamado: liga ou desliga os avisos no celular deste aparelho. */
export function PushToggle({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<"loading" | "unsupported" | "ios" | "off" | "on" | "blocked">("loading");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setState(ios && !standalone ? "ios" : "unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("blocked");
      return;
    }
    navigator.serviceWorker
      .register("/sw.js")
      .then((r) => r.pushManager.getSubscription())
      .then((s) => setState(s ? "on" : "off"))
      .catch(() => setState("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) });
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const res = await savePushSubscription(json);
      setState(res.ok ? "on" : "off");
    } catch {
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading") return null;
  if (state === "ios") return <p className="faint">No iPhone, instale o app primeiro (Compartilhar › Adicionar à Tela de Início) e abra por ele para ligar os avisos.</p>;
  if (state === "unsupported") return <p className="faint">Este navegador não recebe avisos. Tente pelo Chrome no Android ou pelo app instalado no iPhone.</p>;
  if (state === "blocked") return <p className="faint">Os avisos estão bloqueados para este site. Libere nas configurações do navegador e volte aqui.</p>;
  return (
    <div className="mc-push">
      <p className="faint">
        {state === "on"
          ? "Ligado neste aparelho. Você recebe no celular os mesmos avisos do sininho: mesas sorteadas, resultados validados, convocações e lembretes."
          : "Receba no celular os avisos do sininho, mesmo com o site fechado."}
      </p>
      {state === "on" ? (
        <button type="button" className="secondary" disabled={busy} onClick={turnOff}>Desligar neste aparelho</button>
      ) : (
        <button type="button" disabled={busy} onClick={turnOn}>{busy ? "Ligando…" : "Ligar avisos no celular"}</button>
      )}
    </div>
  );
}
