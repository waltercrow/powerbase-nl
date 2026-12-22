"use client";

/** Põe o telão em tela cheia na TV. */
export function FullscreenButton() {
  return (
    <button type="button" className="secondary" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>
      Tela cheia
    </button>
  );
}
