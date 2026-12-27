"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

export type TourStep = { href: string; title: string; text: string; /** Onde fica no menu: na barra, no menu da foto ou no Organizador. */ place: "nav" | "me" | "org" };

const RUN = "pb_tour_step";
const DONE = "pb_tour_done";

/** Tour do site: passa por cada aba, abre a página e explica para que serve. Aparece uma vez; dá para refazer pelo menu. */
export function SiteTour({ steps, firstName }: { steps: TourStep[]; firstName: string }) {
  const path = usePathname();
  const router = useRouter();
  const [step, setStep] = useState<number | null>(null);
  const [invite, setInvite] = useState(false);

  // Lê o estado salvo; "?tour=1" na URL recomeça o tour.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("tour") === "1") {
      url.searchParams.delete("tour");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      localStorage.setItem(RUN, "0");
      setInvite(false);
      setStep(0);
      if (!path.startsWith(steps[0].href)) router.push(steps[0].href);
      return;
    }
    const saved = localStorage.getItem(RUN);
    if (saved != null) setStep(Number(saved));
    // Na tela da chave de acesso o convite espera: ele cobriria os códigos de recuperação no celular. Na mesa e no telão, cobriria os jogadores.
    else if (!localStorage.getItem(DONE)) setInvite(!["/minha-conta/acesso", "/mesa/", "/telao"].some((p) => path.startsWith(p)));
  }, [path, router, steps]);

  const current = step != null ? steps[step] : null;
  const here = current ? path === current.href || path.startsWith(`${current.href}/`) : false;

  // Destaca no cabeçalho onde fica a aba do passo atual.
  useEffect(() => {
    if (!current) return;
    const mobile = window.matchMedia("(max-width: 900px)").matches;
    const el = mobile
      ? document.querySelector(".burger")
      : current.place === "nav"
        ? document.querySelector(`.top-nav > a[href="${current.href}"]`)
        : current.place === "org"
          ? document.querySelector(".top-nav .dropdown > summary")
          : document.querySelector(".top-user .dropdown.me > summary");
    // Depois de cada troca de página o menu é redesenhado; marca de novo no quadro seguinte.
    const id = requestAnimationFrame(() => el?.classList.add("tour-hl"));
    return () => {
      cancelAnimationFrame(id);
      el?.classList.remove("tour-hl");
    };
  }, [current, path]);

  const go = (i: number) => {
    localStorage.setItem(RUN, String(i));
    setStep(i);
    router.push(steps[i].href);
  };
  const finish = () => {
    localStorage.removeItem(RUN);
    localStorage.setItem(DONE, "1");
    setStep(null);
    setInvite(false);
  };

  if (invite && step == null) {
    return (
      <aside className="tour-card" aria-label="Tour do site">
        <b>Olá, {firstName}!</b>
        <p>Quer conhecer o site? São {steps.length} passos rápidos, um por aba.</p>
        <div className="tour-actions">
          <button type="button" onClick={() => { setInvite(false); go(0); }}>Começar o tour</button>
          <button type="button" className="secondary" onClick={finish}>Agora não</button>
        </div>
        <small className="faint">Dá para fazer depois pelo menu da sua foto.</small>
      </aside>
    );
  }
  if (!current || step == null) return null;

  const where = current.place === "nav" ? "na barra de cima" : current.place === "org" ? "no menu Organizador" : "no menu da sua foto";
  return (
    <aside className="tour-card" aria-label="Tour do site" aria-live="polite">
      <div className="tour-top">
        <span className="tour-step">{step + 1} de {steps.length}</span>
        <button type="button" className="tour-x" onClick={finish} aria-label="Sair do tour">×</button>
      </div>
      <b>{current.title}</b>
      <p>{current.text}</p>
      <small className="faint">
        <span className="tour-desk">Fica {where}.</span>
        <span className="tour-mobile">Fica no menu ☰, lá em cima.</span>
      </small>
      <div className="tour-bar" aria-hidden>
        {steps.map((s, i) => (
          <span key={s.href} className={i <= step ? "on" : undefined} />
        ))}
      </div>
      <div className="tour-actions">
        {!here ? (
          <button type="button" onClick={() => go(step)}>Abrir {current.title}</button>
        ) : step < steps.length - 1 ? (
          <button type="button" onClick={() => go(step + 1)}>Próximo: {steps[step + 1].title}</button>
        ) : (
          <button type="button" onClick={finish}>Terminar o tour</button>
        )}
        {step > 0 && (
          <button type="button" className="secondary" onClick={() => go(step - 1)}>Voltar</button>
        )}
      </div>
    </aside>
  );
}
