"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/Avatar";
import { nameList, tableTie, tableWinner } from "@/lib/seating";
import { LANDSCAPE, PORTRAIT, seatSpot } from "@/lib/tableLayout";

type FxSeat = { seat: number; playerId: number; name: string; photo?: number; vp: number | null; outAt: number | null; oustedBy: number | null; withdrew?: boolean };
type Scene = { key: string; kind: "out" | "win"; victim: number | null; hunter: number | null; text: string; ms: number };

const OUT_MS = 3400;
const WIN_MS = 6500;
/** Saída mais antiga que isto não vira cena: o aparelho estava dormindo ou sem internet. */
const FRESH_MS = 90_000;

/** Pedaços da foto: um leque de cacos em volta do meio, cada um voando para o seu lado. */
const SHARDS = ["50% 50%, 0 0, 55% 0", "50% 50%, 55% 0, 100% 0, 100% 35%", "50% 50%, 100% 35%, 100% 100%, 75% 100%", "50% 50%, 75% 100%, 25% 100%", "50% 50%, 25% 100%, 0 100%, 0 60%", "50% 50%, 0 60%, 0 0"];
const DRIFT = [[-14, -60], [46, -48], [58, 26], [4, 62], [-52, 40], [-62, -16]];
const ASHES = Array.from({ length: 16 }, (_, i) => ({ x: Math.round(Math.cos(i * 2.4) * (30 + ((i * 17) % 50))), y: -40 - ((i * 29) % 90), d: (i % 6) * 70 }));

/** Cenas da mesa: a foto do eliminado racha e vira cinza, a ficha de VP voa até quem caçou, e o vencedor brilha no fim. */
export function TableFx({ seats, endedAt, now, nameOf }: { seats: FxSeat[]; endedAt: number | null; now: number; nameOf: (id: number) => string }) {
  const [queue, setQueue] = useState<Scene[]>([]);
  // O que já estava assim quando a tela abriu não vira cena.
  const seen = useRef<{ outs: Map<number, number | null>; ended: number | null } | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = { outs: new Map(seats.map((s) => [s.playerId, s.outAt])), ended: endedAt };
    if (!before) return;
    const scenes: Scene[] = seats
      .filter((s) => s.outAt != null && before.outs.get(s.playerId) === null && now - s.outAt < FRESH_MS)
      .sort((a, b) => a.outAt! - b.outAt!)
      .map((s) => ({
        key: `o${s.playerId}-${s.outAt}`,
        kind: "out",
        victim: s.playerId,
        hunter: s.oustedBy,
        text: s.withdrew ? `${nameOf(s.playerId)} saiu com Withdraw` : s.oustedBy != null ? `${nameOf(s.oustedBy)} eliminou ${nameOf(s.playerId)}` : `${nameOf(s.playerId)} foi eliminado`,
        ms: OUT_MS,
      }));
    if (endedAt != null && before.ended == null && now - endedAt < FRESH_MS) {
      const w = tableWinner(seats);
      const tied = tableTie(seats);
      scenes.push({ key: `w${endedAt}`, kind: "win", victim: null, hunter: w, text: w != null ? `${nameOf(w)} venceu a mesa` : tied.length ? `Empate entre ${nameList(tied.map(nameOf))}` : "Mesa encerrada, sem vencedor", ms: WIN_MS });
    }
    if (scenes.length) setQueue((q) => [...q, ...scenes]);
    // Só reage ao que muda na mesa; a hora e os nomes acompanham.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seats, endedAt]);

  const scene = queue[0];
  const key = scene?.key;
  const ms = scene?.ms ?? 0;
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => setQueue((q) => q.filter((s) => s.key !== key)), ms);
    return () => clearTimeout(t);
  }, [key, ms]);
  if (!scene) return null;

  const spot = (id: number | null, prefix: string) => {
    const i = seats.findIndex((s) => s.playerId === id);
    if (i < 0) return null;
    const l = seatSpot(i, seats.length, LANDSCAPE);
    const p = seatSpot(i, seats.length, PORTRAIT);
    return { [`--${prefix}lx`]: l.x, [`--${prefix}ly`]: l.y, [`--${prefix}px`]: p.x, [`--${prefix}py`]: p.y };
  };
  const from = spot(scene.victim, "");
  const to = spot(scene.hunter, scene.kind === "out" ? "t" : "");
  const victim = seats.find((s) => s.playerId === scene.victim);
  return (
    <div className={`fx ${scene.kind}`} key={scene.key}>
      {scene.kind === "out" && victim && from && (
        <div className="fx-spot" style={from as CSSProperties} aria-hidden="true">
          {SHARDS.map((shape, i) => (
            <span key={i} className="fx-shard" style={{ clipPath: `polygon(${shape})`, "--dx": `${DRIFT[i][0]}%`, "--dy": `${DRIFT[i][1]}%`, "--rot": `${(i % 2 ? 1 : -1) * (14 + i * 5)}deg` } as CSSProperties}>
              <Avatar playerId={victim.playerId} name={victim.name} version={victim.photo} size={56} />
            </span>
          ))}
          {ASHES.map((a, i) => (
            <i key={i} className="fx-ash" style={{ "--dx": `${a.x}%`, "--dy": `${a.y}%`, animationDelay: `${700 + a.d}ms` } as CSSProperties} />
          ))}
        </div>
      )}
      {scene.kind === "out" && from && to && (
        <span className="fx-chip" style={{ ...from, ...to } as CSSProperties} aria-hidden="true">
          +1
        </span>
      )}
      {scene.kind === "win" && to && <div className="fx-spot fx-halo" style={to as CSSProperties} aria-hidden="true" />}
      <p className={`fx-text${scene.kind === "win" ? " win" : ""}`} role="status">
        {scene.text}
      </p>
    </div>
  );
}
