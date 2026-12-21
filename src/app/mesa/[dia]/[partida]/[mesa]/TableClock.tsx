"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { declareChampion, eliminatePlayer, reopenTable, tableClock, undoElimination } from "@/app/actions/clock";
import { Avatar } from "@/components/Avatar";
import { clockElapsed, clockRemaining, currentPredator, currentPrey, finalVps, oustVps, tablePoints, type ClockState } from "@/lib/seating";

type Seat = { seat: number; playerId: number; name: string; roll: number | null; vp: number | null; outAt: number | null; oustedBy: number | null; photo?: number };
type Props = {
  ids: { gameDayId: number; round: number; tableNumber: number };
  me: number;
  canControl: boolean;
  isOrganizer: boolean;
  serverNow: number;
  clock: ClockState;
  championId: number | null;
  endedAt: number | null;
  seats: Seat[];
  /** Versão menor, para ver duas ou três mesas na mesma tela. */
  compact?: boolean;
};

const DURATIONS = [60, 90, 105, 120, 150];
const first = (name: string) => name.split(" ")[0];
const fmtVp = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

function fmt(ms: number) {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}
function played(ms: number) {
  const m = Math.floor(ms / 60_000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}

/** Tela da mesa: os jogadores em volta, na ordem de jogo, e o relógio da partida no meio. */
type QueuedOp = { op: "start" | "pause" | "resume" | "reset"; at: number };

/** Aplica no aparelho um comando do relógio, para ele seguir certo mesmo sem internet. */
function applyOp(c: ClockState, { op, at }: QueuedOp): ClockState {
  if (op === "start") return c.startedAt == null ? { ...c, startedAt: at, pausedAt: null, pausedMs: 0 } : c;
  if (op === "pause") return c.startedAt != null && c.pausedAt == null ? { ...c, pausedAt: at } : c;
  if (op === "resume") return c.pausedAt != null ? { ...c, pausedAt: null, pausedMs: c.pausedMs + Math.max(0, at - c.pausedAt) } : c;
  return { ...c, startedAt: null, pausedAt: null, pausedMs: 0 };
}

export function TableClock({ ids, me, canControl, isOrganizer, serverNow, clock: serverClock, championId, endedAt, seats, compact }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pick, setPick] = useState<number | null>(null);
  const [ending, setEnding] = useState(false);
  const [champ, setChamp] = useState<string>("");
  // Sem internet: os comandos do relógio ficam guardados neste aparelho e vão para o site quando a conexão voltar.
  const key = `pb_clock_${ids.gameDayId}_${ids.round}_${ids.tableNumber}`;
  const [queue, setQueue] = useState<QueuedOp[]>([]);
  const [base, setBase] = useState<ClockState | null>(null);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { base: ClockState; queue: QueuedOp[] } | null;
      if (saved?.queue?.length) {
        setBase(saved.base);
        setQueue(saved.queue);
      }
    } catch {}
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, [key]);
  const clock = queue.length && base ? queue.reduce(applyOp, base) : serverClock;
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
  // Os outros aparelhos da mesa acompanham as mudanças em poucos segundos (a tela de várias mesas atualiza uma vez só).
  useEffect(() => {
    if (compact) return;
    const t = setInterval(() => navigator.onLine && router.refresh(), 8000);
    return () => clearInterval(t);
  }, [router, compact]);

  // Manda os comandos guardados, na ordem, assim que der.
  const flushing = useRef(false);
  const flush = async (items: QueuedOp[]) => {
    if (flushing.current || !items.length) return;
    flushing.current = true;
    let left = items;
    try {
      while (left.length) {
        const fd = new FormData();
        fd.set("gameDayId", String(ids.gameDayId));
        fd.set("round", String(ids.round));
        fd.set("tableNumber", String(ids.tableNumber));
        fd.set("op", left[0].op);
        fd.set("at", String(Math.round(left[0].at)));
        await tableClock(fd);
        left = left.slice(1);
      }
      localStorage.removeItem(key);
      setQueue([]);
      setBase(null);
      setOnline(true);
      router.refresh();
    } catch {
      // O que já foi enviado entra na base; o resto continua guardado.
      const sent = items.slice(0, items.length - left.length);
      const b = sent.reduce(applyOp, base ?? serverClock);
      setOnline(false);
      setBase(b);
      setQueue(left);
      localStorage.setItem(key, JSON.stringify({ base: b, queue: left }));
    } finally {
      flushing.current = false;
    }
  };
  useEffect(() => {
    if (!queue.length) return;
    if (online) void flush(queue);
    const t = setInterval(() => void flush(queue), 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, online]);

  const clockOp = (op: QueuedOp["op"]) => {
    const item = { op, at: Date.now() + skew.current };
    const b = queue.length && base ? base : serverClock;
    const next = [...queue, item];
    setBase(b);
    setQueue(next);
    localStorage.setItem(key, JSON.stringify({ base: b, queue: next }));
  };

  const ended = endedAt != null;
  const running = !ended && clock.startedAt != null && clock.pausedAt == null;
  const total = clock.durationMin * 60_000;
  const left = clockRemaining(clock, now);
  const over = !ended && clock.startedAt != null && left <= 0;
  const warn = !over && !ended && clock.startedAt != null && left <= 15 * 60_000;
  const frac = clock.startedAt == null ? 1 : Math.max(0, left) / total;

  // Mantém a tela acesa enquanto o relógio corre.
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, [running]);

  const send = (fn: (fd: FormData) => Promise<void>, extra?: Record<string, string>) => {
    const fd = new FormData();
    fd.set("gameDayId", String(ids.gameDayId));
    fd.set("round", String(ids.round));
    fd.set("tableNumber", String(ids.tableNumber));
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    start(async () => {
      await fn(fd);
      setPick(null);
      setEnding(false);
      router.refresh();
    });
  };

  const n = seats.length;
  const C = 2 * Math.PI * 46;
  const nameOf = (id: number | null) => (id == null ? "?" : first(seats.find((s) => s.playerId === id)?.name ?? "?"));
  const liveVp = ended ? new Map(seats.map((s) => [s.playerId, s.vp ?? 0])) : oustVps(seats);
  const alive = seats.filter((s) => s.outAt == null);
  const tps = ended ? tablePoints(seats.map((s) => ({ playerId: s.playerId, vp: s.vp ?? 0 }))) : null;
  const atMin = (t: number) => played(clockElapsed(clock, t));
  const status = ended ? "Encerrada · duração" : clock.startedAt == null ? "Pronto para começar" : over ? "Tempo esgotado" : running ? (warn ? "Últimos 15 minutos" : "Em jogo") : "Pausado";

  const openEnd = () => {
    const fv = finalVps(seats);
    const top = Math.max(...fv.values());
    const atTop = [...fv].filter(([, v]) => v === top);
    setChamp(atTop.length === 1 ? String(atTop[0][0]) : "");
    setEnding(true);
  };

  const picked = seats.find((s) => s.playerId === pick);
  const pickedPred = picked && picked.outAt == null ? currentPredator(seats, picked.playerId) : null;
  const lastOne = picked && picked.outAt == null && alive.length === 2 ? alive.find((s) => s.playerId !== picked.playerId) : null;

  return (
    <div className={compact ? "mz-compact" : undefined}>
      {compact && (
        <div className="mz-ctitle">
          <Link href={`/mesa/${ids.gameDayId}/${ids.round}/${ids.tableNumber}`}>Mesa {ids.tableNumber}</Link>
          <span>{n} jogadores</span>
        </div>
      )}
      <div className={`mz-table${over ? " over" : warn ? " warn" : ""}${ended ? " ended" : ""}`}>
        <svg className="mz-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="46" className="mz-ring-bg" />
          <circle cx="50" cy="50" r="46" className="mz-ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
        </svg>
        {/* O jogo anda para a esquerda de cada jogador: visto de cima, no sentido horário. */}
        {seats.map((s, i) => {
          const a = (-90 + (i * 360) / n) * (Math.PI / 180);
          const vp = liveVp.get(s.playerId) ?? 0;
          const cls = `mz-seat${s.playerId === me ? " me" : ""}${s.outAt != null ? " out" : ""}${championId === s.playerId ? " champ" : ""}`;
          const body = (
            <>
              <span className="mz-num">{s.seat}º</span>
              <Avatar playerId={s.playerId} name={s.name} version={s.photo} size={46} />
              <b>{s.playerId === me ? "Você" : first(s.name)}</b>
              <small>
                {[championId === s.playerId ? "Campeão" : "", s.outAt != null ? `fora ${hhmm(s.outAt)}` : "", vp > 0 || ended ? `${fmtVp(vp)} VP` : ""].filter(Boolean).join(" · ")}
              </small>
            </>
          );
          const style = { ["--cx" as string]: Math.cos(a).toFixed(4), ["--cy" as string]: Math.sin(a).toFixed(4) };
          return canControl && !ended ? (
            <button key={s.playerId} type="button" className={cls} style={style} onClick={() => setPick(s.playerId)} aria-label={s.outAt != null ? `${s.name}, eliminado` : `Eliminar ${s.name}`}>
              {body}
            </button>
          ) : (
            <div key={s.playerId} className={cls} style={style}>
              {body}
            </div>
          );
        })}
        <div className="mz-center">
          <span className="mz-status">{status}</span>
          <span className="mz-time" role="timer" aria-live="off">
            {fmt(ended ? clockElapsed(clock, endedAt) : clock.startedAt == null ? total : left)}
          </span>
          <span className="mz-sub">{ended ? `Campeão: ${championId ? nameOf(championId) : "pela conta de VP"}` : `${alive.length} de ${n} na mesa`}</span>
        </div>
      </div>

      {(!online || queue.length > 0) && (
        <p className="mz-offline" role="status">
          {online
            ? "Enviando os comandos do relógio..."
            : "Sem internet: o relógio continua pelo horário deste aparelho. Pausar e continuar ficam guardados e vão para o site quando a conexão voltar. Eliminar e encerrar a mesa precisam de internet."}
        </p>
      )}
      {over && (
        <div className="mz-alert" role="alert">
          <p>O tempo acabou: a partida termina agora. Cada jogador que ainda está na mesa ganha ½ VP.</p>
          {canControl && (
            <button type="button" onClick={openEnd}>
              Declarar campeão
            </button>
          )}
        </div>
      )}
      {ended && (
        <div className="mz-done">
          <p>
            Mesa encerrada às {hhmm(endedAt)}.{" "}
            {championId ? <>Campeão: <b>{seats.find((s) => s.playerId === championId)?.name}</b>.</> : "Sem campeão declarado: vale a conta de VP."}
          </p>
          {isOrganizer && (
            <button type="button" className="secondary" disabled={pending} onClick={() => send(reopenTable)}>
              Reabrir mesa
            </button>
          )}
        </div>
      )}

      {canControl && !ended && (
        <div className="mz-controls">
          {clock.startedAt == null ? (
            <>
              <button type="button" disabled={pending} onClick={() => clockOp("start")}>
                Começar a partida
              </button>
              {!compact && (
                <label className="mz-dur">
                  Duração
                  <select value={clock.durationMin} disabled={pending} onChange={(e) => send(tableClock, { op: "duration", minutes: e.target.value })}>
                    {DURATIONS.map((d) => (
                      <option key={d} value={d}>
                        {d % 60 === 0 ? `${d / 60}h` : `${Math.floor(d / 60)}h${String(d % 60).padStart(2, "0")}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          ) : (
            <>
              {!over &&
                (running ? (
                  <button type="button" disabled={pending} onClick={() => clockOp("pause")}>
                    Pausar
                  </button>
                ) : (
                  <button type="button" disabled={pending} onClick={() => clockOp("resume")}>
                    Continuar
                  </button>
                ))}
              {!over && (
                <button type="button" className="secondary" disabled={pending} onClick={openEnd}>
                  Encerrar e declarar campeão
                </button>
              )}
              {!compact && (
                <button type="button" className="secondary" disabled={pending} onClick={() => window.confirm("Zerar o relógio desta mesa?") && clockOp("reset")}>
                  Zerar relógio
                </button>
              )}
            </>
          )}
          {!compact && (
            <button type="button" className="secondary" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>
              Tela cheia
            </button>
          )}
        </div>
      )}
      {canControl && !ended && clock.startedAt != null && !compact && <p className="mz-hint">Toque no jogador para marcar que foi eliminado.</p>}

      {!compact && (
        <section className="panel mz-order">
          <h3>Ordem de jogo</h3>
          <ol>
            {seats.map((s) => {
              const vp = liveVp.get(s.playerId) ?? 0;
              return (
                <li key={s.playerId} className={`${s.playerId === me ? "me" : ""}${s.outAt != null ? " out" : ""}`}>
                  <span className="mz-num">{s.seat}º</span>
                  <div>
                    <b>
                      {s.name}
                      {s.playerId === me ? " (você)" : ""}
                      {championId === s.playerId ? " · campeão" : ""}
                    </b>
                    <small>
                      {s.outAt != null
                        ? `Eliminado às ${hhmm(s.outAt)}, com ${atMin(s.outAt)} de jogo · VP para ${nameOf(s.oustedBy)}`
                        : alive.length > 1
                          ? `Presa: ${nameOf(currentPrey(seats, s.playerId))} · Predador: ${nameOf(currentPredator(seats, s.playerId))}`
                          : "Último na mesa"}
                      {s.roll != null ? ` · d30: ${s.roll}` : " · escolheu o lugar"}
                    </small>
                  </div>
                  {(vp > 0 || ended) && (
                    <span className="mz-vp">
                      {fmtVp(vp)} VP{tps && <small> · {fmtVp(tps.get(s.playerId) ?? 0)} TP</small>}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="faint">
            O 1º jogador começa. No primeiro turno, transfere 1 de pool; o 2º, 2; o 3º, 3; do 4º em diante, 4. Quem elimina a presa ganha 1 VP; o último na mesa ganha mais 1.
          </p>
        </section>
      )}

      {picked && (
        <div className="mz-modal" role="dialog" aria-modal="true" aria-labelledby="mz-pick-title" onClick={(e) => e.target === e.currentTarget && setPick(null)}>
          <div className="mz-sheet">
            {picked.outAt == null ? (
              <>
                <h3 id="mz-pick-title">Eliminar {picked.name}?</h3>
                <p>
                  Sai agora, às {hhmm(now)}
                  {clock.startedAt != null ? `, com ${atMin(now)} de jogo` : ""}. {pickedPred != null && <>O predador, <b>{nameOf(pickedPred)}</b>, ganha 1 VP.</>}
                </p>
                {lastOne && (
                  <p>
                    Só resta <b>{lastOne.name}</b> na mesa: mais 1 VP e o título de campeão.
                  </p>
                )}
                <div className="mz-sheet-actions">
                  <button type="button" disabled={pending} onClick={() => send(eliminatePlayer, { playerId: String(picked.playerId) })}>
                    Eliminar
                  </button>
                  <button type="button" className="secondary" onClick={() => setPick(null)}>
                    Cancelar
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 id="mz-pick-title">{picked.name} foi eliminado</h3>
                <p>
                  Saiu às {hhmm(picked.outAt)}, com {atMin(picked.outAt)} de jogo. O VP foi para {nameOf(picked.oustedBy)}.
                </p>
                <div className="mz-sheet-actions">
                  <button type="button" className="secondary" disabled={pending} onClick={() => send(undoElimination, { playerId: String(picked.playerId) })}>
                    Desfazer eliminação
                  </button>
                  <button type="button" onClick={() => setPick(null)}>
                    Fechar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {ending && (
        <div className="mz-modal" role="dialog" aria-modal="true" aria-labelledby="mz-end-title" onClick={(e) => e.target === e.currentTarget && setEnding(false)}>
          <div className="mz-sheet">
            <h3 id="mz-end-title">Encerrar a mesa e declarar campeão</h3>
            <p className="muted">
              {alive.length > 1 ? `Quem ainda está na mesa ganha ½ VP: ${alive.map((s) => first(s.name)).join(", ")}.` : "A mesa fecha com o VP de cada um."} Escolha o campeão:
            </p>
            <div className="mz-champs">
              {seats.map((s) => (
                <label key={s.playerId} className={champ === String(s.playerId) ? "on" : undefined}>
                  <input type="radio" name="champ" value={s.playerId} checked={champ === String(s.playerId)} onChange={() => setChamp(String(s.playerId))} />
                  <span>{s.name}</span>
                  <small>{fmtVp(finalVps(seats).get(s.playerId) ?? 0)} VP</small>
                </label>
              ))}
              <label className={champ === "" ? "on" : undefined}>
                <input type="radio" name="champ" value="" checked={champ === ""} onChange={() => setChamp("")} />
                <span>Sem campeão declarado</span>
                <small>vale quem tem mais VP, com pelo menos 2</small>
              </label>
            </div>
            <div className="mz-sheet-actions">
              <button type="button" disabled={pending} onClick={() => send(declareChampion, { championId: champ })}>
                Encerrar mesa
              </button>
              <button type="button" className="secondary" onClick={() => setEnding(false)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
