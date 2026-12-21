// Símbolos oficiais do VTES (SVG do KRCG Static, licença MIT; Dark Pack da Paradox), servidos de /public/vtes.
// Assim os ícones aparecem mesmo se um site de fora estiver fora do ar.

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

/** Nomes de arquivo que não são só o nome do clã sem espaços. */
const CLAN_FILES: Record<string, string> = {
  abomination: "abominations",
  ahrimane: "ahrimanes",
  gargoyle: "gargoyles",
  daughterofcacophony: "daughtersofcacophony",
  harbingerofskulls: "harbingersofskulls",
};

export const clanIcon = (clan: string) => {
  const s = slug(clan);
  return `/vtes/clan/${CLAN_FILES[s] ?? s}.svg`;
};

/** Disciplina pela sigla: minúsculas é o nível inferior, maiúsculas o superior. */
export const discIcon = (abbr: string) => {
  const sup = abbr === abbr.toUpperCase();
  return { src: `/vtes/disc/${sup ? "sup" : "inf"}/${abbr.toLowerCase()}.svg`, sup };
};

export type CardTypeKey =
  | "master"
  | "action"
  | "political"
  | "ally"
  | "equipment"
  | "retainer"
  | "modifier"
  | "reaction"
  | "combat"
  | "event";

/** O evento usa o selo em lua crescente, como na carta. */
export const typeIcon = (t: CardTypeKey) => `/vtes/icon/${t === "event" ? "event-badge" : t}.svg`;

/** Tipo da carta como vem do KRCG ou do CSV ("Action Modifier", "Political Action", "Combat/Reaction"). */
export function typeKeys(type: string): CardTypeKey[] {
  const map: Record<string, CardTypeKey> = {
    master: "master",
    action: "action",
    "political action": "political",
    ally: "ally",
    equipment: "equipment",
    retainer: "retainer",
    "action modifier": "modifier",
    reaction: "reaction",
    combat: "combat",
    event: "event",
  };
  return type
    .split(/[/+]/)
    .map((t) => map[t.trim().toLowerCase()])
    .filter((t): t is CardTypeKey => !!t);
}
