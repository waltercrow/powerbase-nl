"use client";

import { useState } from "react";

/** Copiar a lista em texto, baixar como .txt e abrir a folha de proxies. */
export function ExportDeck({ deckId, name, text, lackey }: { deckId: number; name: string; text: string; lackey: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const file = `${name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "deck"}.txt`;
  return (
    <details className="md-export">
      <summary>Exportar</summary>
      <div className="md-export-menu">
        <button type="button" className="btn-ghost" onClick={copy}>{copied ? "Copiado ✓" : "Copiar lista em texto"}</button>
        <a className="btn-ghost" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`} download={file}>Baixar .txt</a>
        <a className="btn-ghost" href={`data:text/plain;charset=utf-8,${encodeURIComponent(lackey)}`} download={file.replace(/\.txt$/, "-lackey.txt")}>Baixar para o Lackey</a>
        <a className="btn-ghost" href={`/meus-decks/proxies?deck=${deckId}`} target="_blank" rel="noreferrer">Folha de proxies ↗</a>
        <a className="btn-ghost" href={`/meus-decks/ficha?deck=${deckId}`} target="_blank" rel="noreferrer">Ficha para o torneio ↗</a>
        <small className="faint">O texto segue o formato que VDB, Amaranth e JOL importam. O arquivo do Lackey já vem no formato dele.</small>
      </div>
    </details>
  );
}
