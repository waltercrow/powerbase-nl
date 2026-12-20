"use client";

import { updateProfile } from "@/app/actions/account";
import { ActionForm } from "@/components/ActionForm";
import { CLANS } from "@/lib/clans";

type Props = {
  name: string;
  bio: string;
  clan: string | null;
  featured: string | null;
  cover: string | null;
  awards: { key: string; name: string }[];
  cards: string[];
};

/** Editar perfil: nome no leaderboard, frase, clã favorito, conquista em destaque e carta de capa. */
export function ProfileEditor({ name, bio, clan, featured, cover, awards, cards }: Props) {
  return (
    <details className="mc-edit">
      <summary className="btn-solid">Editar perfil</summary>
      <ActionForm action={updateProfile} submitLabel="Salvar perfil" className="mc-edit-form">
        <label>
          Nome no leaderboard
          <input name="name" defaultValue={name} required minLength={2} maxLength={40} />
        </label>
        <label>
          Frase do perfil
          <input name="bio" defaultValue={bio} maxLength={120} placeholder="ex.: Bleed é amor, bleed é vida." />
        </label>
        <label>
          Clã favorito
          <select name="clan" defaultValue={clan ?? ""}>
            <option value="">Nenhum</option>
            {CLANS.map((c) => (
              <option key={c.name} value={c.name}>{c.name}</option>
            ))}
          </select>
        </label>
        <label>
          Conquista em destaque
          <select name="featuredAward" defaultValue={featured ?? ""} disabled={awards.length === 0}>
            <option value="">{awards.length ? "Nenhuma" : "Você ainda não tem conquistas"}</option>
            {awards.map((a) => (
              <option key={a.key} value={a.key}>{a.name}</option>
            ))}
          </select>
        </label>
        <label className="wide">
          Carta de capa
          <input name="cover" list="mc-cards" defaultValue={cover ?? ""} placeholder="Digite o nome de uma carta" maxLength={80} />
          <datalist id="mc-cards">
            {cards.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <small>A arte da carta vira a capa do seu perfil público.</small>
        </label>
      </ActionForm>
    </details>
  );
}
