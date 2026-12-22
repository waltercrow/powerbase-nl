"use client";

import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { openTable } from "@/app/actions/clock";
import { Avatar } from "@/components/Avatar";
import { MAX_SEATS, MIN_SEATS } from "@/lib/tableSize";

type P = { id: number; name: string; photo?: number | null; busy: boolean };

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="jg-new" disabled={pending}>
      {pending ? "Abrindo…" : label}
    </button>
  );
}

const COUNTS = Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, i) => MIN_SEATS + i);

/** Abrir uma mesa: quantos jogadores e quem senta. Os lugares saem na ordem em que forem marcados. */
export function OpenTable({ me, players }: { me: number; players: P[] }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(5);
  const [picked, setPicked] = useState<number[]>([]);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return players.filter((p) => !s || p.name.toLowerCase().includes(s)).sort((a, b) => Number(b.id === me) - Number(a.id === me));
  }, [players, q, me]);
  const toggle = (id: number) =>
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= count ? cur : [...cur, id]));
  const pickCount = (n: number) => {
    setCount(n);
    setPicked((cur) => cur.slice(0, n));
  };
  if (!open)
    return (
      <button type="button" className="jg-new" onClick={() => { setOpen(true); setPicked(players.some((p) => p.id === me && !p.busy) ? [me] : []); }}>
        + Abrir uma mesa
      </button>
    );
  return (
    <form action={openTable} className="card jg-open">
      <div className="jg-open-head">
        <strong>Nova mesa</strong>
        <button type="button" className="linklike" onClick={() => setOpen(false)}>Fechar</button>
      </div>
      <input type="hidden" name="seatCount" value={count} />
      {picked.map((id) => <input key={id} type="hidden" name="players" value={id} />)}
      <p className="jg-open-label">Quantos jogadores?</p>
      <div className="chips jg-count" role="radiogroup" aria-label="Quantos jogadores">
        {COUNTS.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={count === n} className={`chip${count === n ? " on" : ""}`} onClick={() => pickCount(n)}>
            {n === 2 ? "2 (duelo)" : n}
          </button>
        ))}
      </div>
      <p className="jg-open-label">
        Quem joga? <span className="faint">{picked.length} de {count}. Os lugares seguem a ordem em que você marcar.</span>
      </p>
      <input type="search" placeholder="Buscar jogador" value={q} onChange={(e) => setQ(e.target.value)} className="jg-open-search" />
      <ul className="jg-open-list">
        {list.map((p) => {
          const pos = picked.indexOf(p.id);
          const full = pos < 0 && picked.length >= count;
          return (
            <li key={p.id}>
              <button type="button" className={`jg-pick${pos >= 0 ? " on" : ""}`} disabled={p.busy || full} onClick={() => toggle(p.id)} aria-pressed={pos >= 0}>
                <Avatar playerId={p.id} name={p.name} version={p.photo ?? undefined} size={32} />
                <span className="jg-pname">{p.name}{p.id === me ? " (você)" : ""}</span>
                {pos >= 0 ? <em>{pos + 1}º lugar</em> : p.busy ? <small className="faint">em outra mesa</small> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="faint">Pode abrir sem todos: quem faltar, você senta depois pelo + de cada lugar.</p>
      <Submit label={`Abrir mesa de ${count}`} />
    </form>
  );
}
