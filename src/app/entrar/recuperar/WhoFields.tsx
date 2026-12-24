"use client";

import { useState } from "react";

export type PlayerOption = { id: number; name: string };

/** "Quem é você?": um jogador da lista ou alguém novo. Lido pelo formulário nos campos `who` e `name`. */
export function WhoFields({ players }: { players: PlayerOption[] }) {
  const [who, setWho] = useState("");
  return (
    <>
      <label>
        Quem é você?
        <select name="who" value={who} onChange={(e) => setWho(e.target.value)} required>
          <option value="" disabled>Escolha seu nome</option>
          <option value="novo">Sou novo no grupo</option>
          {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      {who === "novo" && <label>Nome e sobrenome<input name="name" autoComplete="name" minLength={2} maxLength={40} required /></label>}
    </>
  );
}

export function readWhoFields(data: FormData): [number | null, string] {
  const who = String(data.get("who") ?? "");
  return [who === "novo" ? null : Number(who), String(data.get("name") ?? "")];
}
