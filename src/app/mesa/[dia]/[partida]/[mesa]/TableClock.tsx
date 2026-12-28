"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { callJudge, confirmResult, contestResult, warnTime, cancelTable, setWinMethod, declareChampion, deleteTable, eliminatePlayer, reopenTable, seatPlayer, shuffleSeats, submitTable, tableClock, undoElimination, unseatPlayer, validateTable } from "@/app/actions/clock";
import { Avatar } from "@/components/Avatar";
import { ClanMark } from "@/components/ClanMark";
import { FullscreenButton } from "@/components/FullscreenButton";
import { clockElapsed, clockRemaining, currentPredator, currentPrey, elapsedAt, finalVps, nameList, oustVps, shortNames, tablePoints, tableTie, tableVpError, tableWinner, type ClockState } from "@/lib/seating";
import { clanColor } from "@/lib/clans";
import { MIN_PLAY_MS } from "@/lib/openSlot";
import { tableRecap } from "@/lib/tableRecap";
import { LANDSCAPE, PORTRAIT, seatSpot } from "@/lib/tableLayout";
import { WIN_METHODS, winMethodLabel } from "@/lib/winMethods";
import { Recap } from "./Recap";
import { NextTable } from "./NextTable";
import { TableFx } from "./TableFx";

type Seat = { seat: number; playerId: number; name: string; roll: number | null; vp: number | null; outAt: number | null; oustedBy: number | null; withdrew?: boolean; confirmed?: boolean; contest?: string; photo?: number; clan?: string | null };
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
  /** Torneio da VEKN: rodada de no mínimo 2 horas. */
  isTournament?: boolean;
  /** O organizador jogou nesta mesa e há outro organizador: quem valida é o outro. */
  needsOtherOrganizer?: boolean;
  /** Lugares escolhidos ao abrir a mesa (2 a 8). */
  seatCount?: number | null;
  /** Versão menor, para ver duas ou três mesas na mesma tela. */
  compact?: boolean;
  /** Mostra a partida no título da versão menor (telão com mesas de várias partidas). */
  showRound?: boolean;
  /** Sorteio de lugares ligado nas configurações. */
  drawOn?: boolean;
  /** Pode apagar a mesa antes de começar (quem abriu ou o organizador). */
  canDelete?: boolean;
  submittedAt?: number | null;
  validatedAt?: number | null;
  /** Jogadores que podem sentar (busy: já estão em outra mesa desta partida). */
  roster?: { id: number; name: string; photo?: number; busy: number | null }[];
  /** Como o campeão venceu. */
  winMethod?: string | null;
  /** Cartas na mesa: o deck de cada jogador, revelado depois da validação. */
  /** Os pontos vão para o placar ao encerrar, sem esperar o organizador. */
  autoPublish?: boolean;
  /** Mesa da noite de hoje: ao encerrar, oferece abrir a próxima. */
  canReplay?: boolean;
  decks?: { playerId: number; name: string; archetype: string | null; href: string | null }[];
};

const DURATIONS = [60, 90, 105, 120, 150];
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

export function TableClock({ ids, me, canControl, isOrganizer, serverNow, clock: serverClock, championId, endedAt, seats, seatCount = null, isTournament = false, needsOtherOrganizer = false, compact, showRound, drawOn, canDelete, submittedAt = null, validatedAt = null, roster = [], winMethod = null, decks = [], autoPublish = false, canReplay = false }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pick, setPick] = useState<number | null>(null);
  const [vpTo, setVpTo] = useState<string>("");
  /** Lugar vazio (ou ocupado, para trocar) escolhido para sentar alguém, antes de a partida começar. */
  const [slot, setSlot] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [ending, setEnding] = useState(false);
  /** O último comando não chegou ao site (sem internet, por exemplo). */
  const [failed, setFailed] = useState(false);
  /** VP de cada um na janela de encerrar ou corrigir. */
  const [vps, setVps] = useState<Record<number, number>>({});
  const [judge, setJudge] = useState<string | null>(null);
  const [contest, setContest] = useState<string | null>(null);
  // Sem internet: os comandos do relógio ficam guardados neste aparelho e vão para o site quando a conexão voltar.
  const key = `pb_clock_${ids.gameDayId}_${ids.round}_${ids.tableNumber}`;
  const [queue, setQueue] = useState<QueuedOp[]>([]);
  const [base, setBase] = useState<ClockState | null>(null);
  // A fila mais recente: um toque dado enquanto o anterior ainda está indo para o site não pode se perder.
  const queueRef = useRef<QueuedOp[]>([]);
  const saveQueue = (b: ClockState | null, items: QueuedOp[]) => {
    queueRef.current = items;
    setBase(items.length ? b : null);
    setQueue(items);
    try {
      if (items.length) localStorage.setItem(key, JSON.stringify({ base: b, queue: items }));
      else localStorage.removeItem(key);
    } catch {}
  };
  const [online, setOnline] = useState(true);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { base: ClockState; queue: QueuedOp[] } | null;
      if (saved?.queue?.length) {
        queueRef.current = saved.queue;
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
      saveQueue(items.reduce(applyOp, base ?? serverClock), queueRef.current.slice(items.length));
      setOnline(true);
      router.refresh();
    } catch {
      // O que já foi enviado entra na base; o resto continua guardado.
      const sent = items.slice(0, items.length - left.length);
      const b = sent.reduce(applyOp, base ?? serverClock);
      setOnline(false);
      saveQueue(b, queueRef.current.slice(sent.length));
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
    saveQueue(queue.length && base ? base : serverClock, [...queueRef.current, item]);
  };

  const ended = endedAt != null;
  const running = !ended && clock.startedAt != null && clock.pausedAt == null;
  const total = clock.durationMin * 60_000;
  const left = clockRemaining(clock, now);
  const over = !ended && clock.startedAt != null && left <= 0;
  const warn = !over && !ended && clock.startedAt != null && left <= 15 * 60_000;
  const frac = clock.startedAt == null ? 1 : Math.max(0, left) / total;

  // Faltam 10 minutos: pede ao servidor o aviso para a mesa (ele confere o tempo e manda uma vez só).
  const warned = useRef(false);
  useEffect(() => {
    if (warned.current || !running || left > 10 * 60_000 || left <= 0) return;
    warned.current = true;
    const fd = new FormData();
    fd.set("gameDayId", String(ids.gameDayId));
    fd.set("round", String(ids.round));
    fd.set("tableNumber", String(ids.tableNumber));
    warnTime(fd).catch(() => (warned.current = false));
  }, [running, left, ids]);

  // Mantém a tela acesa enquanto o relógio corre.
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let off = false;
    // O aparelho solta o bloqueio quando a pessoa troca de aplicativo: pede de novo na volta.
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then((l) => {
        if (off) void l.release().catch(() => {});
        else lock = l;
      }).catch(() => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
    };
  }, [running]);

  const send = (fn: (fd: FormData) => Promise<void>, extra?: Record<string, string>) => {
    const fd = new FormData();
    fd.set("gameDayId", String(ids.gameDayId));
    fd.set("round", String(ids.round));
    fd.set("tableNumber", String(ids.tableNumber));
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    setFailed(false);
    start(async () => {
      try {
        await fn(fd);
      } catch (e) {
        // Apagar a mesa muda de página por aqui; o resto é falha de conexão, e a tela continua de pé.
        unstable_rethrow(e);
        setFailed(true);
        return;
      }
      setPick(null);
      setEnding(false);
      setSlot(null);
      setQuery("");
      router.refresh();
    });
  };

  // Esc fecha a janela aberta.
  const openPick = (id: number | null) => {
    setVpTo("");
    setPick(id);
  };
  useEffect(() => {
    if (pick == null && slot == null && !ending) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setVpTo("");
      setPick(null);
      setSlot(null);
      setEnding(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [pick, slot, ending]);

  const n = seats.length;
  const short = shortNames(seats);
  const C = 2 * Math.PI * 46;
  const nameOf = (id: number | null) => (id == null ? "?" : (short.get(id) ?? "?"));
  const liveVp = ended ? new Map(seats.map((s) => [s.playerId, s.vp ?? 0])) : oustVps(seats);
  const alive = seats.filter((s) => s.outAt == null);
  /** Quem fez a vitória (GW): sai só da conta de VP, e o destaque não muda isso. */
  const winnerId = ended ? tableWinner(seats) : null;
  const tied = ended ? tableTie(seats) : [];
  const tps = ended ? tablePoints(seats.map((s) => ({ playerId: s.playerId, vp: s.vp ?? 0 }))) : null;
  const atMin = (t: number) => played(elapsedAt(clock, t));
  const validated = validatedAt != null;
  /** Montando a mesa: ainda dá para sentar, trocar e tirar jogadores. */
  const setup = !ended && clock.startedAt == null && seats.every((s) => s.outAt == null);
  const status = validated
    ? "Validada"
    : ended
      ? "Encerrada"
      : setup
        ? n < 2
          ? "Montando"
          : "Tudo pronto"
        : over
          ? "Tempo esgotado"
          : running
            ? warn
              ? "Últimos 15 min"
              : "Em jogo"
            : clock.startedAt == null
              ? "Não começou"
              : "Pausado";
  // Lugares em volta da mesa: 5 (ou 6, quando os 5 estão ocupados) enquanto monta; depois, só os ocupados.
  const slots = setup && canControl && !compact ? Array.from({ length: seatCount ? Math.max(seatCount, n) : Math.min(6, Math.max(5, n + (n >= 5 ? 1 : 0))) }, (_, i) => i + 1) : seats.map((s) => s.seat);
  const seatAt = new Map(seats.map((s) => [s.seat, s]));

  const openEnd = () => {
    setVps(Object.fromEntries(ended ? seats.map((s) => [s.playerId, s.vp ?? 0]) : finalVps(seats)));
    setEnding(true);
  };
  const endError = ending ? tableVpError(seats.map((s) => vps[s.playerId] ?? 0), n) : null;
  const endWinner = ending ? tableWinner(seats.map((s) => ({ playerId: s.playerId, vp: vps[s.playerId] ?? 0 }))) : null;
  const endTied = ending && !endError ? tableTie(seats.map((s) => ({ ...s, vp: vps[s.playerId] ?? 0 }))) : [];
  const sendEnd = (extra?: Record<string, string>) => send(declareChampion, { ...Object.fromEntries(seats.map((s) => [`vp_${s.playerId}`, String(vps[s.playerId] ?? 0)])), ...extra });

  const picked = seats.find((s) => s.playerId === pick);
  const pickedPred = picked && picked.outAt == null ? currentPredator(seats, picked.playerId) : null;
  const lastOne = picked && picked.outAt == null && alive.length === 2 ? alive.find((s) => s.playerId !== picked.playerId) : null;
  const slotSeat = slot != null ? seatAt.get(slot) : undefined;
  const q = query.trim().toLowerCase();
  const choices = roster.filter((p) => !seats.some((s) => s.playerId === p.id) && (!q || p.name.toLowerCase().includes(q)));

  return (
    <div className={compact ? "mz-compact" : "mz-single"}>
      {compact && (
        <div className="mz-ctitle">
          <Link href={`/mesa/${ids.gameDayId}/${ids.round}/${ids.tableNumber}`}>Mesa {ids.tableNumber}</Link>
          <span>{showRound ? `${ids.round}ª partida · ` : ""}{n} {n === 1 ? "jogador" : "jogadores"}</span>
        </div>
      )}
      <div className="mz-main">
      <div className="mz-stage">
      <div className={`mz-table${over ? " over" : warn ? " warn" : ""}${ended ? " ended" : ""}${setup ? " setup" : ""}`}>
        <div className="mz-rail" aria-hidden="true">
          <div className="mz-felt">
            <span className="mz-brand">POWERBASE NL</span>
          </div>
        </div>
        {/* O jogo anda para a esquerda de cada jogador: visto de cima, no sentido horário. */}
        {slots.map((seatNo, i) => {
          const l = seatSpot(i, slots.length, LANDSCAPE);
          const p = seatSpot(i, slots.length, PORTRAIT);
          const style = { "--lx": l.x, "--ly": l.y, "--px": p.x, "--py": p.y } as CSSProperties;
          const s = seatAt.get(seatNo);
          if (!s)
            return (
              <button key={`e${seatNo}`} type="button" className="mz-seat empty" style={style} onClick={() => setSlot(seatNo)} aria-label={`Sentar alguém no ${seatNo}º lugar`}>
                <span className="mz-plus">+</span>
                <small>{seatNo}º lugar</small>
              </button>
            );
          const vp = liveVp.get(s.playerId) ?? 0;
          const cls = `mz-seat${s.playerId === me ? " me" : ""}${s.outAt != null ? " out" : ""}${(winnerId ?? championId) === s.playerId ? " champ" : ""}`;
          const body = (
            <>
              <span className={`mz-face${s.clan ? " clan" : ""}`} style={s.clan ? ({ "--clan": clanColor(s.clan) } as CSSProperties) : undefined}>
                <Avatar playerId={s.playerId} name={s.name} version={s.photo} size={56} />
                {s.clan && <ClanMark clan={s.clan} />}
                <span className="mz-num">{s.seat}º</span>
                {(vp > 0 || ended) && <span className="mz-chip">{fmtVp(vp)}</span>}
              </span>
              <b>{s.playerId === me ? "Você" : short.get(s.playerId)}</b>
              <small>{[winnerId === s.playerId ? "Venceu" : tied.includes(s.playerId) ? "Empatou" : championId === s.playerId ? "Destaque" : "", s.outAt != null ? `fora ${hhmm(s.outAt)}` : ""].filter(Boolean).join(" · ")}</small>
            </>
          );
          if (canControl && setup && !compact)
            return (
              <button key={s.playerId} type="button" className={cls} style={style} onClick={() => setSlot(seatNo)} aria-label={`Trocar ou tirar ${s.name}`}>
                {body}
              </button>
            );
          return canControl && !ended && !setup ? (
            <button key={s.playerId} type="button" className={cls} style={style} onClick={() => openPick(s.playerId)} aria-label={s.outAt != null ? `${s.name}, eliminado` : `Eliminar ${s.name}`}>
              {body}
            </button>
          ) : (
            <div key={s.playerId} className={cls} style={style}>
              {body}
            </div>
          );
        })}
        <TableFx seats={seats} endedAt={endedAt} now={now} nameOf={(id) => nameOf(id)} />
        <div className="mz-center">
          <svg className="mz-ring" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="46" className="mz-ring-bg" />
            <circle cx="50" cy="50" r="46" className="mz-ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
          </svg>
          <span className="mz-status">{status}</span>
          <span className="mz-time" role="timer" aria-live="off">
            {fmt(ended ? clockElapsed(clock, endedAt) : clock.startedAt == null ? total : left)}
          </span>
          <span className="mz-sub">
            {ended ? "tempo de jogo" : setup ? `${n} ${n === 1 ? "sentado" : "sentados"}` : `${alive.length} de ${n} na mesa`}
          </span>
        </div>
      </div>
      </div>

      {failed && (
        <p className="mz-offline" role="alert">
          Não deu para enviar. Confira a internet e tente de novo.
        </p>
      )}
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
              Encerrar a mesa
            </button>
          )}
        </div>
      )}
      {ended && (
        <div className={`mz-done${validated ? " ok" : ""}`}>
          <p>
            Mesa encerrada às {hhmm(endedAt)}.{" "}
            {winnerId != null ? (
              <>Vitória (GW): <b>{seats.find((s) => s.playerId === winnerId)?.name}</b>, com {fmtVp(liveVp.get(winnerId) ?? 0)} VP.</>
            ) : (
              tied.length ? <><b>Empate</b> entre {nameList(tied.map((id) => nameOf(id)))}. Cada um fica com o seu VP, sem GW.</> : "Ninguém fez a vitória (GW): precisa de pelo menos 2 VP e mais que todos."
            )}
            {championId != null && championId !== winnerId && <> Destaque: {short.get(championId)}.</>}
          </p>
          {validated ? (
            <p className="mz-flag ok">Os pontos já estão no leaderboard.</p>
          ) : submittedAt != null ? (
            <p className="mz-flag">Enviada para validação às {hhmm(submittedAt)}. {isOrganizer ? "Confira e valide." : "Aguardando o organizador."}</p>
          ) : (
            <p className="mz-flag">
              Ainda não está no leaderboard{autoPublish && clock.startedAt != null && clockElapsed(clock, endedAt) < MIN_PLAY_MS ? ", porque teve menos de 1 minuto de jogo" : ""}. {isOrganizer ? "Se a mesa valeu, confira e valide." : "Se a mesa valeu, mande para o organizador validar."}
            </p>
          )}
          {canReplay && canControl && !compact && <NextTable gameDayId={ids.gameDayId} players={seats.map((s) => s.playerId)} />}
          {!compact && (
            <div className="mz-confirm">
              {!validated && <p>
                <b>Confirmações:</b>{" "}
                {seats.map((s, i) => (
                  <span key={s.playerId} className={s.contest ? "bad" : s.confirmed ? "ok" : "wait"} title={s.contest || undefined}>
                    {i > 0 && ", "}
                    {short.get(s.playerId)} {s.contest ? "contestou" : s.confirmed ? "✓" : "(falta)"}
                  </span>
                ))}
              </p>}
              {seats
                .filter((s) => s.contest)
                .map((s) => (
                  <p key={s.playerId} className="mz-flag">
                    {short.get(s.playerId)} contestou: {s.contest}
                  </p>
                ))}
              {(() => {
                const mine = seats.find((s) => s.playerId === me);
                if (!mine) return null;
                if (contest != null)
                  return (
                    <div className="mz-inline">
                      <input value={contest} onChange={(e) => setContest(e.target.value)} maxLength={200} placeholder="O que está errado? Ex.: o VP do Bruno era meu" aria-label="Motivo da contestação" />
                      <button type="button" disabled={pending} onClick={() => { send(contestResult, { reason: contest }); setContest(null); }}>Enviar</button>
                      <button type="button" className="secondary" onClick={() => setContest(null)}>Cancelar</button>
                    </div>
                  );
                return (
                  <div className="mz-inline">
                    {!mine.confirmed && !validated && (
                      <button type="button" disabled={pending} onClick={() => send(confirmResult)}>Confirmo o resultado</button>
                    )}
                    <button type="button" className="secondary" disabled={pending} onClick={() => setContest("")}>Contestar</button>
                  </div>
                );
              })()}
            </div>
          )}
          {(winnerId != null || championId || winMethod) && (
            <div className="mz-how">
              <span>Como venceu:</span>
              {canControl && (!validated || isOrganizer) && !compact ? (
                WIN_METHODS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    title={m.hint}
                    className={`chip${winMethod === m.key ? " on" : ""}`}
                    disabled={pending}
                    onClick={() => send(setWinMethod, { method: winMethod === m.key ? "" : m.key })}
                  >
                    {m.label}
                  </button>
                ))
              ) : (
                <b>{winMethodLabel(winMethod) ?? "não marcado"}</b>
              )}
            </div>
          )}
          {validated && decks.length > 0 && !compact && (
            <div className="mz-decks">
              <h4>Cartas na mesa</h4>
              <ul>
                {decks.map((d) => (
                  <li key={d.playerId}>
                    <span>{short.get(d.playerId)}</span>
                    {d.href ? <a href={d.href}>{d.name}</a> : <b>{d.name}</b>}
                    {d.archetype && <small>{d.archetype}</small>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!compact && (
            <div className="mz-done-actions">
              {isOrganizer && !validated && !needsOtherOrganizer && (
                <button type="button" disabled={pending} onClick={() => send(validateTable)}>
                  Validar e publicar no placar
                </button>
              )}
              {isOrganizer && !validated && needsOtherOrganizer && <p className="faint">Você jogou nesta mesa: quem valida é o outro organizador.</p>}
              {!isOrganizer && canControl && !validated && submittedAt == null && (
                <button type="button" disabled={pending} onClick={() => send(submitTable)}>
                  Enviar para validação
                </button>
              )}
              {isOrganizer && (
                <button type="button" className="secondary" disabled={pending} onClick={openEnd}>
                  Corrigir o VP
                </button>
              )}
              {isOrganizer && (
                <button
                  type="button"
                  className="secondary"
                  disabled={pending}
                  onClick={() => (!validated || window.confirm("Reabrir tira esta mesa do placar oficial até validar de novo. Continuar?")) && send(reopenTable)}
                >
                  Reabrir mesa
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {ended && validated && !compact && (
        <Recap
          events={tableRecap(seats, clock.startedAt, endedAt)}
          people={seats}
          duration={clock.startedAt != null ? played(clockElapsed(clock, endedAt)) : null}
          hour={hhmm}
          nameOf={(id) => nameOf(id)}
          vpOf={(id) => fmtVp(liveVp.get(id) ?? 0)}
        />
      )}

      {canControl && !ended && (
        <div className="mz-controls">
          {clock.startedAt == null ? (
            <>
              <button type="button" disabled={pending || n < 2} onClick={() => clockOp("start")}>
                Começar a partida
              </button>
              {!compact && drawOn && setup && n >= 2 && (
                <button type="button" className="secondary" disabled={pending} onClick={() => send(shuffleSeats)}>
                  Sortear lugares
                </button>
              )}
              {!compact && (
                <label className="mz-dur">
                  Duração
                  <select value={clock.durationMin} disabled={pending} onChange={(e) => send(tableClock, { op: "duration", minutes: e.target.value })}>
                    {DURATIONS.filter((d) => !isTournament || d >= 120).map((d) => (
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
                  Encerrar a mesa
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
            <>
              {judge == null && (
                <button type="button" className="secondary" onClick={() => setJudge("")}>
                  Chamar juiz
                </button>
              )}
              <FullscreenButton />
            </>
          )}
        </div>
      )}
      {canControl && !validated && !compact && (ended || judge != null) && (
        <div className="mz-judge">
          {judge == null ? (
            <button type="button" className="secondary" onClick={() => setJudge("")}>Chamar juiz</button>
          ) : (
            <div className="mz-inline">
              <input value={judge} onChange={(e) => setJudge(e.target.value)} maxLength={140} placeholder="Motivo (opcional)" aria-label="Motivo do chamado" />
              <button type="button" disabled={pending} onClick={() => { send(callJudge, { reason: judge }); setJudge(null); }}>Chamar</button>
              <button type="button" className="secondary" onClick={() => setJudge(null)}>Cancelar</button>
            </div>
          )}
        </div>
      )}

      {canControl && setup && !compact && (
        <p className="mz-hint">
          {n < 2 ? "Toque no + de cada lugar para sentar os jogadores, na ordem da mesa. A partida começa com 2 jogadores ou mais." : "Toque num jogador para trocar ou tirar da mesa."}
          {canDelete && !isOrganizer && (
            <>
              {" "}
              <button type="button" className="linklike danger" disabled={pending} onClick={() => window.confirm("Apagar esta mesa?") && send(deleteTable)}>
                Apagar mesa
              </button>
            </>
          )}
        </p>
      )}
      {canControl && !ended && !setup && !compact && <p className="mz-hint">Toque no jogador para marcar que foi eliminado. O site guarda a hora de cada eliminação.</p>}

      </div>

      {!compact && n > 0 && (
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
                      {winnerId === s.playerId ? " · venceu a mesa" : tied.includes(s.playerId) ? " · empatou" : championId === s.playerId ? " · destaque" : ""}
                    </b>
                    <small>
                      {s.outAt != null
                        ? `${s.withdrew ? "Withdraw" : "Fora"} às ${hhmm(s.outAt)}, com ${atMin(s.outAt)} de jogo · ${s.withdrew ? "levou ½ VP" : s.oustedBy != null ? `VP para ${nameOf(s.oustedBy)}` : "ninguém levou o VP"}`
                        : n < 2
                          ? "Esperando os outros jogadores"
                          : ended && alive.length > 1
                            ? "Ficou até o fim"
                          : alive.length > 1
                            ? `Presa: ${nameOf(currentPrey(seats, s.playerId))} · Predador: ${nameOf(currentPredator(seats, s.playerId))}`
                            : "Último na mesa"}
                      {s.roll != null ? ` · d30: ${s.roll}` : ""}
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

      {isOrganizer && !compact && (
        <p className="mz-hint mz-cancel">
          Foi uma mesa de teste ou aberta por engano?{" "}
          <button
            type="button"
            className="linklike danger"
            disabled={pending}
            onClick={() =>
              window.confirm("Cancelar esta mesa? Ela sai do placar e os avisos dela somem para todos os jogadores. Não dá para desfazer.") && send(cancelTable)
            }
          >
            Cancelar mesa
          </button>
        </p>
      )}

      {slot != null && (
        <div className="mz-modal" role="dialog" aria-modal="true" aria-labelledby="mz-slot-title" onClick={(e) => e.target === e.currentTarget && setSlot(null)}>
          <div className="mz-sheet">
            <h3 id="mz-slot-title">{slotSeat ? `${slot}º lugar: ${slotSeat.name}` : `Quem senta no ${slot}º lugar?`}</h3>
            {slotSeat && (
              <div className="mz-sheet-actions mz-sheet-top">
                <button type="button" className="secondary danger" disabled={pending} onClick={() => send(unseatPlayer, { seat: String(slot) })}>
                  Tirar da mesa
                </button>
                <span className="faint">ou escolha quem entra no lugar:</span>
              </div>
            )}
            <input className="mz-search" autoFocus={window.matchMedia("(pointer: fine)").matches} placeholder="Buscar jogador" value={query} onChange={(e) => setQuery(e.target.value)} />
            <div className="mz-roster">
              {choices.length === 0 && <p className="faint">Ninguém encontrado.</p>}
              {choices.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={pending || p.busy != null}
                  className={p.id === me ? "me" : undefined}
                  onClick={() => send(seatPlayer, { seat: String(slot), playerId: String(p.id) })}
                >
                  <Avatar playerId={p.id} name={p.name} version={p.photo} size={36} />
                  <span>{p.name}{p.id === me ? " (você)" : ""}</span>
                  {p.busy != null && <small>na mesa {p.busy}</small>}
                </button>
              ))}
            </div>
            <div className="mz-sheet-actions">
              <button type="button" className="secondary" onClick={() => setSlot(null)}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {picked && (
        <div className="mz-modal" role="dialog" aria-modal="true" aria-labelledby="mz-pick-title" onClick={(e) => e.target === e.currentTarget && openPick(null)}>
          <div className="mz-sheet">
            {picked.outAt == null ? (
              <>
                <h3 id="mz-pick-title">Eliminar {picked.name}?</h3>
                <p>
                  Sai agora, às {hhmm(now)}
                  {clock.startedAt != null ? `, com ${atMin(now)} de jogo` : ""}.
                </p>
                <label className="mz-vpto">
                  Quem leva o VP
                  <select value={vpTo} onChange={(e) => setVpTo(e.target.value)}>
                    <option value="">{pickedPred != null ? `O predador, ${nameOf(pickedPred)}` : "O predador"}</option>
                    {alive.filter((s) => s.playerId !== picked.playerId && s.playerId !== pickedPred).map((s) => (
                      <option key={s.playerId} value={s.playerId}>{s.name} (por uma carta)</option>
                    ))}
                    <option value="ninguem">Ninguém</option>
                  </select>
                </label>
                {lastOne && (
                  <p>
                    Só resta <b>{lastOne.name}</b> na mesa: ganha mais 1 VP.
                  </p>
                )}
                <div className="mz-sheet-actions">
                  <button type="button" disabled={pending} onClick={() => { send(eliminatePlayer, { playerId: String(picked.playerId), by: vpTo }); setVpTo(""); }}>
                    Eliminar
                  </button>
                  <button type="button" className="secondary" disabled={pending} title="Sai com ½ VP, e ninguém ganha VP pela saída" onClick={() => { send(eliminatePlayer, { playerId: String(picked.playerId), withdraw: "1" }); setVpTo(""); }}>
                    Saiu com Withdraw (½ VP)
                  </button>
                  <button type="button" className="secondary" onClick={() => openPick(null)}>
                    Cancelar
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 id="mz-pick-title">{picked.name} {picked.withdrew ? "saiu com Withdraw" : "está fora"}</h3>
                <p>
                  Saiu às {hhmm(picked.outAt)}, com {atMin(picked.outAt)} de jogo.{" "}
                  {picked.withdrew ? "Levou ½ VP, e ninguém ganhou VP pela saída." : picked.oustedBy != null ? `O VP foi para ${nameOf(picked.oustedBy)}.` : "Ninguém levou o VP."}
                </p>
                <div className="mz-sheet-actions">
                  <button type="button" className="secondary" disabled={pending} onClick={() => send(undoElimination, { playerId: String(picked.playerId) })}>
                    Desfazer eliminação
                  </button>
                  <button type="button" onClick={() => openPick(null)}>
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
            <h3 id="mz-end-title">{ended ? "Corrigir o VP" : "Encerrar a mesa"}</h3>
            <p className="muted">
              {ended
                ? "Acerte o VP de cada um. O placar é refeito na hora."
                : `Confira o VP de cada um.${alive.length > 1 ? " Quem ainda está na mesa entra com ½ VP." : ""} Se alguma eliminação não foi marcada, acerte aqui.`}
            </p>
            {alive.length > 1 && (
              <button type="button" className="secondary mz-tie" onClick={() => setVps(Object.fromEntries(finalVps(seats)))}>
                Empate: ½ VP para quem ficou na mesa
              </button>
            )}
            <ul className="mz-vps">
              {seats.map((s) => {
                const v = vps[s.playerId] ?? 0;
                return (
                  <li key={s.playerId} className={endWinner === s.playerId ? "on" : undefined}>
                    <span>
                      <b>{s.name}</b>
                      {endWinner === s.playerId && <small>vence a mesa</small>}
                    </span>
                    <button type="button" className="secondary" aria-label={`Tirar ½ VP de ${s.name}`} disabled={v <= 0} onClick={() => setVps({ ...vps, [s.playerId]: v - 0.5 })}>−</button>
                    <output aria-label={`VP de ${s.name}`}>{fmtVp(v)}</output>
                    <button type="button" className="secondary" aria-label={`Dar ½ VP para ${s.name}`} disabled={v >= n} onClick={() => setVps({ ...vps, [s.playerId]: v + 0.5 })}>+</button>
                  </li>
                );
              })}
            </ul>
            {endError ? (
              <p className="msg error" role="alert">{endError}</p>
            ) : (
              <p className="mz-winner">
                {endWinner != null ? <>Vitória (GW): <b>{seats.find((s) => s.playerId === endWinner)?.name}</b></> : endTied.length ? <><b>Empate</b> entre {nameList(endTied.map((id) => nameOf(id)))}: cada um fica com o seu VP, sem GW.</> : "Ninguém vence: precisa de pelo menos 2 VP e mais que todos."}
              </p>
            )}
            <div className="mz-sheet-actions">
              <button type="button" disabled={pending || endError != null} onClick={() => sendEnd()}>
                {pending ? "Salvando…" : ended ? "Salvar o VP" : "Encerrar a mesa"}
              </button>
              {!ended && isOrganizer && !needsOtherOrganizer && !autoPublish && (
                <button type="button" className="secondary" disabled={pending || endError != null} onClick={() => sendEnd({ validate: "1" })}>
                  Encerrar e validar
                </button>
              )}
              <button type="button" className="secondary" onClick={() => setEnding(false)}>
                Cancelar
              </button>
            </div>
            {!ended && (
              <p className="faint">
                {autoPublish ? "Os pontos entram no leaderboard ao encerrar. Mesa com menos de 1 minuto de jogo não conta." : "Os pontos entram no leaderboard depois que o organizador validar."}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
