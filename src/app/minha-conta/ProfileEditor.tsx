"use client";

import { updateProfile } from "@/app/actions/account";
import { ActionForm } from "@/components/ActionForm";
import { CLANS } from "@/lib/clans";
import { CoverPicker } from "./CoverPicker";
import { useEditMode } from "./EditMode";

type Props = {
  name: string;
  bio: string;
  clan: string | null;
  featured: string | null;
  cover: string | null;
  coverImg: string | null;
  awards: { key: string; name: string }[];
  cards: string[];
};

/** Editar perfil: nome no leaderboard, frase, clã favorito, conquista em destaque e carta de capa. */
export function ProfileEditor({ name, bio, clan, featured, cover, coverImg, awards, cards }: Props) {
  const { editing, setEditing } = useEditMode();
  const chosen = (featured ?? "").split(",").filter(Boolean);
  if (!editing) {
    return (
      <button type="button" className="mc-edit-open" onClick={() => setEditing(true)}>
        Editar perfil
      </button>
    );
  }
  return (
    <div className="mc-edit">
      <ActionForm action={updateProfile} submitLabel="Salvar perfil" className="mc-edit-form" onDone={() => setEditing(false)}>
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
        <fieldset className="mc-crest">
          <legend>Brasão: até 3 conquistas no seu perfil</legend>
          {[0, 1, 2].map((i) => (
            <select key={i} name="featuredAward" defaultValue={chosen[i] ?? ""} disabled={awards.length === 0} aria-label={`${i + 1}ª conquista do brasão`}>
              <option value="">{awards.length ? "Nenhuma" : "Você ainda não tem conquistas"}</option>
              {awards.map((a) => (
                <option key={a.key} value={a.key}>{a.name}</option>
              ))}
            </select>
          ))}
          <small className="faint">O deck do brasão é o que você marca como principal em Meus decks.</small>
        </fieldset>
        <CoverPicker name={cover} img={coverImg} suggestions={cards} />
      </ActionForm>
      <button type="button" className="secondary mc-edit-cancel" onClick={() => setEditing(false)}>
        Cancelar
      </button>
    </div>
  );
}
