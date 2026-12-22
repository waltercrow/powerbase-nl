/** Categorias do Conclave (fórum). */
export const FORUM_CATEGORIES = [
  { key: "regras", label: "Regras", hint: "Dúvidas de regra e julgamentos" },
  { key: "decks", label: "Decks", hint: "Listas, ideias e ajustes" },
  { key: "iniciantes", label: "Iniciantes", hint: "Para quem está começando" },
  { key: "trocas", label: "Trocas", hint: "Cartas, coleções e compras" },
  { key: "playgroup", label: "Playgroup", hint: "Assuntos do grupo" },
] as const;
export const categoryLabel = (k: string) => FORUM_CATEGORIES.find((c) => c.key === k)?.label ?? k;
