"use client";

import { useEffect, useState } from "react";

/** Põe a tela em cheia (TV, tablet) e volta. Some onde o navegador não deixa, como no iPhone. */
export function FullscreenButton() {
  const [ok, setOk] = useState(false);
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOk(Boolean(document.fullscreenEnabled));
    const sync = () => setOn(document.fullscreenElement != null);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  if (!ok) return null;
  return (
    <button type="button" className="secondary" onClick={() => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>
      {on ? "Sair da tela cheia" : "Tela cheia"}
    </button>
  );
}
