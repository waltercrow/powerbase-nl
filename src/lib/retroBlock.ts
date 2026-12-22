/** Categorias dos Prêmios do Sabá (votação de fim de ano) e das Cartas malditas. */
export const SABBAT_AWARDS = [
  { key: "deck-criativo", label: "Deck mais criativo", pick: "deck", hint: "O deck que mais surpreendeu a mesa" },
  { key: "jogada", label: "Jogada do ano", pick: "player", hint: "Quem fez a jogada que todo mundo lembra. Conte qual foi." },
  { key: "virada", label: "Maior virada", pick: "player", hint: "Quem estava perdido e venceu a mesa" },
  { key: "carta-maldita", label: "Carta maldita", pick: "card", hint: "A carta mais irritante de enfrentar no ano" },
] as const;
export type SabbatKey = (typeof SABBAT_AWARDS)[number]["key"];
