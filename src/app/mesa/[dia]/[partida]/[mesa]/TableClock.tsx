"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { tableClock } from "@/app/actions/clock";
import { Avatar } from "@/components/Avatar";
import { clockRemaining, type ClockState } from "@/lib/seating";

type Seat = { seat: number; playerId: number; name: string; roll: number | null; vp: number | null; photo?: number };
type Props = {
  ids: { gameDayId: number; round: number; tableNumber: number };
  me: number;
  canControl: boolean;
  serverNow: number;
  clock: ClockState;
  seats: Seat[];
};

const DURATIONS = [60, 90, 105, 120, 150];
const first = (name: string) => name.split(" ")[0];
const fmtVp = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));

function fmt(ms: number) {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

/** Tela da mesa: os jogadores em volta, na ordem de jogo, e o relógio da partida no meio. */
export function TableClock({ ids, me, canControl, serverNow, clock, seats }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // Diferença entre o relógio do servidor e o deste aparelho, para todos verem o mesmo tempo.
  const skew = useRef(serverNow - Date.now());
  useEffect(() => {
    skew.current = serverNow - Date.now();
  }, [serverNow]);
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew.current), 250);
    return () => clearInterval(t);
  }, []);
  // Os outros aparelhos da mesa acompanham as mudanças (pausa, recomeço) em poucos segundos.
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(t);
  }, [router]);

  const running = clock.startedAt != null && clock.pausedAt == null;
  const total = clock.durationMin * 60_000;
  const left = clockRemaining(clock, now);
  const over = clock.startedAt != null && left <= 0;
  const warn = !over && clock.startedAt != null && left <= 15 * 60_000;
  const frac = clock.startedAt == null ? 1 : Math.max(0, left) / total;

  // Mantém a tela acesa enquanto o relógio corre.
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, [running]);

  const send = (op: string, extra?: Record<string, string>) => {
    const fd = new FormData();
    fd.set("gameDayId", String(ids.gameDayId));
    fd.set("round", String(ids.round));
    fd.set("tableNumber", String(ids.tableNumber));
    fd.set("op", op);
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    start(async () => {
      await tableClock(fd);
      router.refresh();
    });
  };

  const n = seats.length;
  const C = 2 * Math.PI * 46;
  const status = clock.startedAt == null ? "Pronto para começar" : over ? "Tempo esgotado" : running ? (warn ? "Últimos 15 minutos" : "Em jogo") : "Pausado";

  return (
    <>
      <div className={`mz-table${over ? " over" : warn ? " warn" : ""}`} style={{ ["--n" as string]: n }}>
        <svg className="mz-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="46" className="mz-ring-bg" />
          <circle cx="50" cy="50" r="46" className="mz-ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
        </svg>
        {/* O jogo anda para a esquerda de cada jogador: visto de cima, no sentido horário. */}
        {seats.map((s, i) => {
          const a = (-90 + (i * 360) / n) * (Math.PI / 180);
          return (
            <div
              key={s.playerId}
              className={`mz-seat${s.playerId === me ? " me" : ""}`}
              style={{ ["--cx" as string]: Math.cos(a).toFixed(4), ["--cy" as string]: Math.sin(a).toFixed(4) }}
            >
              <span className="mz-num">{s.seat}º</span>
              <Avatar playerId={s.playerId} name={s.name} version={s.photo} size={46} />
              <b>{s.playerId === me ? "Você" : first(s.name)}</b>
            </div>
          );
        })}
        <div className="mz-center">
          <span className="mz-status">{status}</span>
          <span className="mz-time" role="timer" aria-live="off">
            {fmt(clock.startedAt == null ? total : left)}
          </span>
          <span className="mz-sub">{clock.durationMin} min de partida</span>
        </div>
      </div>

      {over && (
        <p className="mz-alert" role="alert">
          O tempo acabou: a partida termina agora. Cada jogador que ainda está na mesa ganha ½ VP. Quem já saiu fica com o que tinha.
        </p>
      )}

      {canControl && (
        <div className="mz-controls">
          {clock.startedAt == null ? (
            <>
              <button type="button" disabled={pending} onClick={() => send("start")}>
                Começar a partida
              </button>
              <label className="mz-dur">
                Duração
                <select value={clock.durationMin} disabled={pending} onChange={(e) => send("duration", { minutes: e.target.value })}>
                  {DURATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d % 60 === 0 ? `${d / 60}h` : `${Math.floor(d / 60)}h${String(d % 60).padStart(2, "0")}`}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              {!over && (running ? (
                <button type="button" disabled={pending} onClick={() => send("pause")}>
                  Pausar
                </button>
              ) : (
                <button type="button" disabled={pending} onClick={() => send("resume")}>
                  Continuar
                </button>
              ))}
              <button
                type="button"
                className="secondary"
                disabled={pending}
                onClick={() => window.confirm("Zerar o relógio desta mesa?") && send("reset")}
              >
                Zerar relógio
              </button>
            </>
          )}
          <button type="button" className="secondary" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>
            Tela cheia
          </button>
        </div>
      )}

      <section className="panel mz-order">
        <h3>Ordem de jogo</h3>
        <ol>
          {seats.map((s, i) => {
            const prey = seats[(i + 1) % n];
            const pred = seats[(i - 1 + n) % n];
            return (
              <li key={s.playerId} className={s.playerId === me ? "me" : undefined}>
                <span className="mz-num">{s.seat}º</span>
                <div>
                  <b>{s.name}{s.playerId === me ? " (você)" : ""}</b>
                  <small>
                    Presa: {first(prey.name)} · Predador: {first(pred.name)}
                    {s.roll != null ? ` · d30: ${s.roll}` : " · escolheu o lugar"}
                  </small>
                </div>
                {s.vp != null && <span className="mz-vp">{fmtVp(s.vp)} VP</span>}
              </li>
            );
          })}
        </ol>
        <p className="faint">O 1º jogador começa. No primeiro turno, transfere 1 de pool; o 2º, 2; o 3º, 3; do 4º em diante, 4.</p>
      </section>
    </>
  );
}
