"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { openTable } from "@/app/actions/clock";
import type { ActionState } from "@/app/actions/state";

/** Mesa encerrada: abre a próxima com os mesmos jogadores, nos mesmos lugares, ou deixa trocar quem joga. */
export function NextTable({ gameDayId, players }: { gameDayId: number; players: number[] }) {
  const [state, action, pending] = useActionState(openTable, {} as ActionState);
  const open = () => {
    const fd = new FormData();
    fd.set("gameDayId", String(gameDayId));
    for (const id of players) fd.append("players", String(id));
    startTransition(() => action(fd));
  };
  return (
    <div className="mz-next">
      <button type="button" disabled={pending} onClick={open}>{pending ? "Abrindo a mesa…" : "Abrir a próxima mesa com os mesmos jogadores"}</button>
      <Link href={`/jogar?com=${players.join(",")}`} className="btn-ghost">Trocar jogadores</Link>
      {state.error && <p className="msg error" role="alert">{state.error}</p>}
    </div>
  );
}
