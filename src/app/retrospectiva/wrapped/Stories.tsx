"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

export type Slide = { kicker: string; big: string; text: string; list?: string[]; tone: number };

const DURATION = 6500;

/** Telas do "seu ano" em sequência, no estilo stories: toque à direita avança, à esquerda volta. */
export function Stories({ slides, back }: { slides: Slide[]; back: string }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const last = slides.length - 1;
  const go = useCallback((d: number) => setI((v) => Math.min(last, Math.max(0, v + d))), [last]);

  useEffect(() => {
    if (paused || i === last) return;
    const t = setTimeout(() => go(1), DURATION);
    return () => clearTimeout(t);
  }, [i, paused, last, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const s = slides[i];
  return (
    <div className={`wr tone-${s.tone}`}>
      <div className="wr-bars">
        {slides.map((_, k) => (
          <span key={k} className={k < i ? "done" : k === i ? (paused ? "now paused" : "now") : ""}>
            <i key={k === i ? `a${i}` : undefined} style={k === i ? { animationDuration: `${DURATION}ms` } : undefined} />
          </span>
        ))}
      </div>
      <Link href={back} className="wr-close" aria-label="Fechar">×</Link>
      <div
        className="wr-stage"
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerLeave={() => setPaused(false)}
      >
        <button type="button" className="wr-tap prev" aria-label="Anterior" onClick={() => go(-1)} />
        <button type="button" className="wr-tap next" aria-label="Próxima" onClick={() => go(1)} />
        <div className="wr-card" key={i}>
          <p className="wr-kicker">{s.kicker}</p>
          <p className="wr-big">{s.big}</p>
          <p className="wr-text">{s.text}</p>
          {s.list && (
            <ul className="wr-list">
              {s.list.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
          {i === last && (
            <div className="wr-end">
              <button type="button" onClick={() => setI(0)}>Ver de novo</button>
              <Link href={back} className="btn-ghost">Voltar à retrospectiva</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
