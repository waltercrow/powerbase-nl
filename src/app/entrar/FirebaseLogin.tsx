"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { firebaseLogin, type FirebaseResult } from "@/app/actions/firebase";
import { requestAccess } from "@/app/actions/recover";
import { GoogleButton } from "@/components/GoogleButton";
import { passwordRules } from "@/lib/password";
import { readWhoFields, WhoFields, type PlayerOption } from "./recuperar/WhoFields";

type Client = typeof import("@/lib/firebaseClient");
type Step = "start" | "verify" | "second" | "who" | "sent" | "codes";

/** Entrar com o Google ou com qualquer e-mail e senha. Quem ainda não tem conta segue para o pedido de acesso. */
export function FirebaseLogin({ players, back }: { players: PlayerOption[]; back: string }) {
  // Carregado antes do toque: se a janela do Google demorar a abrir, o navegador bloqueia.
  const client = useRef<Client | null>(null);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>("start");
  const [mode, setMode] = useState<"enter" | "create" | "forgot">("enter");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [idToken, setIdToken] = useState("");
  const [found, setFound] = useState<FirebaseResult>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    void import("@/lib/firebaseClient").then((m) => { client.current = m; setReady(true); });
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNote("");
    await action().catch(() => setError("Sem conexão com o site. Tente de novo."));
    setBusy(false);
  }
  /** Passo no Firebase; o erro dele já vira texto. */
  async function ask<T>(step: () => Promise<T>): Promise<T | undefined> {
    try {
      return await step();
    } catch (e) {
      setError(client.current!.explainFirebase(e));
      return undefined;
    }
  }
  function change(to: "enter" | "create" | "forgot") {
    setStep("start");
    setMode(to);
    setPassword("");
    setShow(false);
    setError("");
    setNote("");
  }
  const leave = () => window.location.assign(back || "/minha-conta/acesso");

  async function enter(token: string, code = "") {
    setIdToken(token);
    const res = await firebaseLogin(token, code);
    if (res.error) return setError(res.error);
    if (res.ok) return leave();
    setFound(res);
    if (res.second) return setStep("second");
    if (res.token) return setStep("who");
    if (res.codes) setStep("codes");
  }

  const google = () =>
    run(async () => {
      const token = await ask(client.current!.googleToken);
      if (token) await enter(token);
    });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const fb = client.current!;
    void run(async () => {
      if (step === "second") return enter(idToken, String(data.get("code") ?? ""));
      if (step === "who") {
        const res = await requestAccess(found.token!, ...readWhoFields(data));
        return res.ok ? setStep("sent") : setError(res.error ?? "Não deu para mandar o pedido.");
      }
      if (step === "verify") {
        const token = await ask(fb.verifiedToken);
        if (token) return enter(token);
        if (token === null) setError("O e-mail ainda não foi confirmado. Abra o link que mandamos e toque aqui de novo.");
        return;
      }
      if (mode === "forgot") {
        if ((await ask(() => fb.resetPassword(email).then(() => true))) !== true) return;
        setMode("enter");
        return setNote(`Se ${email} tiver login, o link para criar outra senha chega em instantes. Veja também o spam.`);
      }
      const broken = mode === "create" ? passwordRules(password, [email.split("@")[0]]).filter((r) => !r.ok) : [];
      if (broken.length) return setError(`A senha ainda não cumpre: ${broken.map((r) => r.label).join("; ")}.`);
      const token = await ask(() => fb.passwordToken(email, password, mode === "create"));
      if (token) return enter(token);
      if (token === null) setStep("verify");
    });
  }

  if (step === "sent") {
    return (
      <div className="fb fb-focus" aria-live="polite">
        <strong>Pedido enviado</strong>
        <p>O organizador só confere se é você, uma única vez. Depois que ele liberar, entre de novo por aqui, do mesmo jeito.</p>
      </div>
    );
  }
  if (step === "codes") {
    return (
      <div className="fb fb-focus pk-codes" aria-live="polite">
        <strong>Guarde seus códigos de recuperação</strong>
        <p>Em um aparelho novo, pedimos a sua senha e um destes códigos. Cada um funciona uma vez e eles não aparecem de novo.</p>
        <ul>{found.codes!.map((c) => <li key={c}>{c}</li>)}</ul>
        {error && <p className="msg error" role="alert">{error}</p>}
        <button type="button" className="fb-submit" disabled={busy} onClick={() => void run(() => enter(idToken))}>Já guardei</button>
      </div>
    );
  }
  const start = step === "start";
  const rules = passwordRules(password, [email.split("@")[0]]);
  return (
    <div className={start && mode === "enter" ? "fb" : "fb fb-focus"}>
      {start && mode === "enter" && (
        <>
          <GoogleButton label="Entrar com Google" disabled={busy || !ready} onClick={() => void google()} />
          <div className="login-or">ou com o seu e-mail</div>
        </>
      )}
      {start && mode !== "enter" && (
        <div>
          <strong>{mode === "create" ? "Criar conta" : "Criar outra senha"}</strong>
          <p className="note">{mode === "create" ? "Serve qualquer e-mail. Mandamos um link para confirmar que ele é seu." : "Mandamos um link para o seu e-mail. Por ele, você cria outra senha."}</p>
        </div>
      )}
      <form onSubmit={submit} className="pw-form">
        {start && (
          <>
            <label>E-mail<input name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} required /></label>
            {mode !== "forgot" && (
              <div>
                <label htmlFor="fb-password">Senha</label>
                <div className="fb-pass">
                  <input id="fb-password" name="password" type={show ? "text" : "password"} autoComplete={mode === "create" ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} maxLength={200} required />
                  <button type="button" aria-label={show ? "Esconder a senha" : "Mostrar a senha"} onClick={() => setShow(!show)}>{show ? "Esconder" : "Mostrar"}</button>
                </div>
              </div>
            )}
            {mode === "create" && (
              <ul className="pw-rules">
                {rules.map((r) => <li key={r.label} className={password && r.ok ? "ok" : ""}>{password && r.ok ? "✓" : "○"} {r.label}</li>)}
              </ul>
            )}
          </>
        )}
        {step === "verify" && <p>Mandamos um link para {email}. Abra, confirme e volte para esta tela. Se não chegar, veja no spam.</p>}
        {step === "second" && (
          <>
            <p>Este aparelho é novo. Confirme com um código de recuperação ou do autenticador.</p>
            <label>Código<input name="code" autoComplete="one-time-code" autoCapitalize="characters" maxLength={40} required autoFocus /></label>
          </>
        )}
        {step === "who" && (
          <>
            <p>E-mail confirmado. Ele ainda não está em nenhuma conta, então diga quem é você:</p>
            <WhoFields players={players} />
          </>
        )}
        <button type="submit" className="fb-submit" disabled={busy || !ready}>
          {busy ? "Aguarde…" : step === "verify" ? "Já confirmei" : step === "who" ? "Pedir acesso" : step === "second" || mode === "enter" ? "Entrar" : mode === "create" ? "Criar conta" : "Mandar link"}
        </button>
      </form>
      {error && <p className="msg error" role="alert">{error}</p>}
      {note && <p className="msg ok" aria-live="polite">{note}</p>}
      <div className="fb-links">
        {start && mode === "enter" ? (
          <>
            <button type="button" className="linklike" onClick={() => change("create")}>Criar conta</button>
            <button type="button" className="linklike" onClick={() => change("forgot")}>Esqueci a senha</button>
          </>
        ) : (
          <button type="button" className="linklike" disabled={busy} onClick={() => change("enter")}>Voltar</button>
        )}
      </div>
    </div>
  );
}
