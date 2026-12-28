"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Falha ao carregar uma tela: dá para tentar de novo ou voltar às mesas. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="card" role="alert">
      <h1>Não deu para carregar esta tela</h1>
      <p className="muted">Pode ter sido a conexão. Se você estava abrindo ou encerrando uma mesa, confira em Jogar antes de repetir: ela pode já ter sido salva.</p>
      <div className="dy-buttons">
        <button type="button" onClick={() => retry()}>Tentar de novo</button>
        <Link href="/jogar" className="btn-ghost">Ver as mesas em Jogar</Link>
      </div>
    </div>
  );
}
