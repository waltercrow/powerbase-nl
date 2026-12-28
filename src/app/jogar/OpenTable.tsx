"use client";

import { startTransition, useActionState, useMemo, useState, type FormEvent } from "react";
import { openTable } from "@/app/actions/clock";
import type { ActionState } from "@/app/actions/state";
import { Avatar } from "@/components/Avatar";
import { MAX_SEATS, MIN_SEATS } from "@/lib/tableSize";

type P = { id: number; name: string; photo?: number | null; busy: string | null };

/** Abrir uma mesa: marca quem joga, na ordem dos lugares, e abre. O tamanho da mesa sai de quantos foram marcados. */
export function OpenTable({ me, players, last, start }: { me: number; players: P[]; last: number[]; start: number[] | null }) {
  const free = (ids: number[]) => ids.filter((id) => players.some((p) => p.id === id && !p.busy)).slice(0, MAX_SEATS);
  const [open, setOpen] = useState(start != null);
  const [picked, setPicked] = useState<number[]>(() => free(start ?? []));
  const [q, setQ] = useState("");
  const [state, action, pending] = useActionState(openTable, {} as ActionState);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    // Primeiro você, depois quem jogou a última mesa: em geral são os mesmos.
    const rank = (p: P) => (p.id === me ? 0 : last.includes(p.id) ? 1 : 2);
    return players.filter((p) => !s || p.name.toLowerCase().includes(s)).sort((a, b) => rank(a) - rank(b));
  }, [players, q, me, last]);
  const toggle = (id: number) =>
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_SEATS ? cur : [...cur, id]));
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };
  const same = free(last);
  if (!open)
    return (
      <button type="button" className="jg-new" onClick={() => { setOpen(true); setPicked(free([me])); }}>
        + Abrir uma mesa
      </button>
    );
  return (
    <form action={action} onSubmit={submit} className="card jg-open">
      <div className="jg-open-head">
        <strong>Nova mesa</strong>
        <button type="button" className="linklike" onClick={() => setOpen(false)}>Fechar</button>
      </div>
      {picked.map((id) => <input key={id} type="hidden" name="players" value={id} />)}
      <p className="jg-open-label">Toque em quem vai jogar, na ordem da mesa.</p>
      <div className="jg-open-quick">
        {same.length >= MIN_SEATS && same.join() !== picked.join() && (
          <button type="button" className="secondary" onClick={() => setPicked(same)}>Os mesmos da última mesa</button>
        )}
        {picked.length > 0 && <button type="button" className="linklike" onClick={() => setPicked([])}>Limpar</button>}
      </div>
      <input type="search" placeholder="Buscar jogador" aria-label="Buscar jogador" value={q} onChange={(e) => setQ(e.target.value)} className="jg-open-search" />
      <ul className="jg-open-list">
        {list.map((p) => {
          const pos = picked.indexOf(p.id);
          return (
            <li key={p.id}>
              <button type="button" className={`jg-pick${pos >= 0 ? " on" : ""}`} disabled={p.busy != null || (pos < 0 && picked.length >= MAX_SEATS)} onClick={() => toggle(p.id)} aria-pressed={pos >= 0}>
                <Avatar playerId={p.id} name={p.name} version={p.photo ?? undefined} size={32} />
                <span className="jg-pname">{p.name}{p.id === me ? " (você)" : ""}</span>
                {pos >= 0 ? <em>{pos + 1}º lugar</em> : p.busy ? <small className="faint">{p.busy}</small> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {state.error && <p className="msg error" role="alert">{state.error}</p>}
      <button type="submit" className="jg-new" disabled={pending || picked.length < MIN_SEATS}>
        {pending ? "Abrindo a mesa…" : picked.length < MIN_SEATS ? `Marque pelo menos ${MIN_SEATS} jogadores` : `Abrir mesa com ${picked.length} jogadores`}
      </button>
    </form>
  );
}
