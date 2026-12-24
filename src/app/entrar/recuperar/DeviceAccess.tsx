"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { claimDeviceAccess, requestDeviceAccess } from "@/app/actions/recover";
import { readWhoFields, WhoFields, type PlayerOption } from "./WhoFields";

/** Para quem não tem e-mail, e para todos enquanto o e-mail do site estiver desligado: a pessoa pede neste aparelho, o organizador libera, e a tela entra sozinha. */
export function DeviceAccess({ players, mail, waiting }: { players: PlayerOption[]; mail: boolean; waiting: { code: string | null; name: string } | null }) {
  const router = useRouter();
  const [code, setCode] = useState(waiting?.code ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!code) return;
    let stop = false;
    const check = async () => {
      if (document.hidden) return;
      const res = await claimDeviceAccess().catch(() => null);
      if (stop || !res) return;
      if (res.state === "in") window.location.assign("/minha-conta/acesso");
      if (res.state === "gone") {
        setCode("");
        setError("O pedido não foi liberado ou expirou. Você pode pedir de novo.");
        // O e-mail do site pode ter sido ligado enquanto a tela esperava.
        router.refresh();
      }
    };
    void check();
    const timer = setInterval(check, 8000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stop = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [code, router]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const [playerId, name] = readWhoFields(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    const res = await requestDeviceAccess(playerId, name).catch(() => null);
    if (res?.matchCode) setCode(res.matchCode);
    else setError(res?.error ?? "Sem conexão com o site. Tente de novo.");
    setBusy(false);
  }

  if (code) {
    return (
      <section className="panel" aria-live="polite">
        <h3>Pedido enviado</h3>
        <p>O organizador já foi avisado. Se ele perguntar, o seu número é:</p>
        <p className="pk-number">{code}</p>
        <p className="faint">Quando ele liberar, esta tela entra sozinha. Pode fechar e voltar depois, neste mesmo aparelho e navegador. O pedido vale por 7 dias.</p>
      </section>
    );
  }
  return (
    <section className="panel">
      <h3>{mail ? "Não tem e-mail?" : "Pedir acesso neste aparelho"}</h3>
      <p>{mail && "Peça acesso neste aparelho. "}O organizador só confirma que é você. Depois, você cria a sua chave ou senha e guarda os códigos para voltar sozinho.</p>
      <form onSubmit={submit} className="pw-form">
        <WhoFields players={players} />
        {error && <p className="msg error" role="alert">{error}</p>}
        <div className="pk-actions"><button type="submit" className={mail ? "secondary" : ""} disabled={busy}>{busy ? "Aguarde…" : "Pedir acesso"}</button></div>
      </form>
    </section>
  );
}
