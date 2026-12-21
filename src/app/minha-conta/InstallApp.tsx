"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void> };

/** Botão de instalar o site como app. No iPhone, explica o caminho pelo Compartilhar. */
export function InstallApp() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  if (installed) return <p className="faint">O app já está instalado neste aparelho.</p>;
  if (event)
    return (
      <button type="button" onClick={() => event.prompt().then(() => setEvent(null))}>
        Instalar o app
      </button>
    );
  return (
    <p className="faint">
      {ios
        ? "No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início”."
        : "No celular, abra o menu do navegador e escolha “Instalar app” ou “Adicionar à tela inicial”."}
    </p>
  );
}
