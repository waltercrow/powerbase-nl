"use client";

import { useEffect, useRef, useState } from "react";

/** Arte da carta. Sem imagem (ou se ela não carregar), mostra uma moldura com o nome. */
export function CardArt({ name, src, className, crypt }: { name: string; src?: string; className?: string; crypt?: boolean }) {
  const [failed, setFailed] = useState(!src);
  const img = useRef<HTMLImageElement>(null);
  // A imagem pode falhar antes da página ficar interativa; confere ao montar.
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth === 0) setFailed(true);
  }, []);
  const cls = `card-art ${crypt ? "crypt" : ""} ${className ?? ""}`;
  if (failed || !src) {
    return (
      <span className={`${cls} blank`} title={name}>
        <span>{name}</span>
      </span>
    );
  }
  return (
    <span className={cls} title={name}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src={src} alt={name} loading="lazy" onError={() => setFailed(true)} />
    </span>
  );
}
