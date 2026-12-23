"use client";

import { useState } from "react";

/** Compartilha o link do perfil: usa a folha de compartilhar do celular, ou copia o link. */
export function ShareProfile({ name }: { name: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = window.location.href.split("?")[0];
    const data = { title: `${name} · Powerbase NL`, text: `O perfil de ${name.split(" ")[0]} no Powerbase NL`, url };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(url);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }
    } catch {
      /* compartilhamento cancelado */
    }
  };
  return (
    <button type="button" className="btn-ghost pf-share" onClick={share}>
      {done ? "Link copiado ✓" : "Compartilhar perfil"}
    </button>
  );
}
