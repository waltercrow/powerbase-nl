"use client";

import { useEffect, useRef, useState } from "react";
import { linkGoogle } from "@/app/actions/firebase";
import type { AccessResult } from "@/app/actions/state";
import { GoogleButton } from "@/components/GoogleButton";

type Client = typeof import("@/lib/firebaseClient");

/** Liga a conta Google de quem já entrou. */
export function GooglePanel({ linked, organizer, busy, run }: { linked: string | null; organizer: boolean; busy: boolean; run: (action: () => Promise<AccessResult>) => void }) {
  // Carregado antes do toque: se a janela do Google demorar a abrir, o navegador bloqueia.
  const client = useRef<Client | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void import("@/lib/firebaseClient").then((m) => { client.current = m; setReady(true); });
  }, []);

  async function link(): Promise<AccessResult> {
    const fb = client.current!;
    let token: string;
    try {
      token = await fb.googleToken();
    } catch (e) {
      return { error: fb.explainFirebase(e) };
    }
    return linkGoogle(token);
  }

  return (
    <section className="panel" id="email">
      <h3>Conta Google ou e-mail</h3>
      <p>
        {linked ? `Ligada: ${linked}. ` : "Ligue a sua conta Google e entre com um toque em qualquer aparelho. "}
        {organizer ? "Como sua conta é de organizador, um aparelho novo também pede um código de recuperação ou do autenticador." : "Se trocar de celular, você volta sozinho."}
      </p>
      <GoogleButton label={linked ? "Trocar a conta Google" : "Ligar conta Google"} disabled={busy || !ready} onClick={() => run(link)} />
    </section>
  );
}
