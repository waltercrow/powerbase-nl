"use client";

import { useEffect, useRef, useState } from "react";
import { clanColor, clanMark } from "@/lib/clans";

/** Símbolo do clã (ícone do KRCG, o mesmo que as ferramentas de VTES usam). Sem o ícone, mostra as iniciais na cor do clã. */
export function ClanMark({ clan, size = 30 }: { clan: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // A imagem pode falhar antes da página ficar interativa; confere ao montar.
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth === 0) setFailed(true);
  }, []);
  const file = clan.toLowerCase().replace(/[^a-z]/g, "");
  const style = { width: size, height: size, background: clanColor(clan) };
  if (failed) {
    return (
      <span className="clan-mark" style={{ ...style, fontSize: size * 0.36 }} title={clan}>
        {clanMark(clan)}
      </span>
    );
  }
  return (
    <span className="clan-mark icon" style={style} title={clan}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src={`https://static.krcg.org/svg/clan/${file}.svg`} alt="" onError={() => setFailed(true)} />
    </span>
  );
}
