"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Atualiza a página de tempos em tempos, para acompanhar o que muda nos outros aparelhos. */
export function Refresher({ every = 8000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => navigator.onLine && router.refresh(), every);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
