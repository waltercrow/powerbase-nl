// Leitura do texto das cartas para o simulador de partida (Meus decks > Simular partida).
// O texto vem do KRCG, em inglês. Aqui só reconhecemos os padrões que mudam o que o simulador oferece.

export type SimCard = { name: string; types: string[]; text?: string; clan?: string };
export type SimVamp = { name: string; text?: string };

export type Kind = "master" | "masterOn" | "perm" | "equip" | "retainer" | "ally" | "action" | "other";

export const cardText = (c: { text?: string }) => (c.text ?? "").replace(/\s+/g, " ").trim();

/** Nome sem o "ADV", para achar a versão base de um vampiro avançado. O KRCG escreve "Theo Bell (G2 ADV)" e "Theo Bell (G2)". */
export const baseName = (name: string) =>
  name
    .replace(/\s*\(([^)]*)\)\s*$/, (_m, inner: string) => {
      const rest = inner.replace(/\bADV\b/i, "").trim();
      return rest ? ` (${rest})` : "";
    })
    .trim();
export const isAdvanced = (name: string) => /\([^)]*\bADV\b[^)]*\)\s*$/i.test(name);

export type MergeCard = { name: string; adv?: boolean; group?: string };
const advOf = (c: MergeCard) => Boolean(c.adv) || isAdvanced(c.name);

/** Pode mesclar: mesmo vampiro (mesmo nome e grupo), um avançado e o outro base. */
export const canMerge = (a: MergeCard, b: MergeCard) =>
  baseName(a.name).toLowerCase() === baseName(b.name).toLowerCase() && advOf(a) !== advOf(b) && (!a.group || !b.group || a.group === b.group);
export const isAdvancedCard = advOf;

const SECT = /^(?:Advanced,\s*)?(Camarilla|Sabbat|Anarch|Independent|Laibon)\b/i;
const TITLE = /\b(Prince|Baron|Justicar|Primogen|Inner Circle|Cardinal|Archbishop|Bishop|Priscus|Regent|Magaji|Kholo|Imperator)\b/i;

export const isAnarch = (v: SimVamp) => SECT.exec(cardText(v))?.[1]?.toLowerCase() === "anarch";
/** O título fica no começo do texto, antes do primeiro ":" (ex.: "Camarilla Brujah Justicar:"). */
export const isTitled = (v: SimVamp) => TITLE.test(cardText(v).split(":")[0].slice(0, 80));

/** Custo para virar anarch (regra "Become Anarch"): 2 de sangue, ou 1 se você já controla outro anarch pronto. */
export const anarchCost = (otherAnarchReady: boolean) => (otherAnarchReady ? 1 : 2);

export const hasType = (c: SimCard, t: string) => c.types.includes(t);

/** O que acontece ao jogar a carta: vai para as cinzas, fica na mesa, ou fica embaixo de um servo. */
export function kindOf(c: SimCard): Kind {
  const t = cardText(c);
  if (hasType(c, "Master")) {
    if (/put this card on (?:a|an|any|one)\b[^.]*\bvampire/i.test(t)) return "masterOn";
    if (/put this card in play|\blocation\b/i.test(t)) return "perm";
    return "master";
  }
  if (hasType(c, "Event")) return "perm";
  if (hasType(c, "Equipment")) return "equip";
  if (hasType(c, "Retainer")) return "retainer";
  if (hasType(c, "Ally")) return "ally";
  if (c.types.some((x) => x === "Action" || x === "Political Action")) return "action";
  return "other";
}

/** Carta única: não dá para ter duas iguais em jogo (o simulador não modela a disputa). */
export const isUnique = (c: SimCard) => /^(?:master:\s*)?unique\b/i.test(cardText(c));
export const isTrifle = (c: SimCard) => /\btrifle\b/i.test(cardText(c));
export const isOutOfTurn = (c: SimCard) => /^(?:master:\s*)?out-of-turn/i.test(cardText(c));

/** Efeitos reconhecidos. Cada um vira um botão no simulador. */
export const fx = {
  /** Heart of Nizchetus */
  drawThenBottom: (c: SimCard) => /draw up to (\d) cards without discarding/i.exec(cardText(c)) && /bottom of your library/i.test(cardText(c)) ? Number(/draw up to (\d)/i.exec(cardText(c))![1]) : 0,
  /** Shilmulo Tarot: começa com N cartas do topo. */
  holdsTop: (c: SimCard) => Number(/move the top (\d) cards of your library to this/i.exec(cardText(c))?.[1] ?? 0),
  /** Shilmulo Tarot: +1 carta do topo na fase de desvirar. */
  feedsOnUnlock: (c: SimCard) => /during your unlock phase, you can move the top card of your library to this/i.test(cardText(c)),
  /** Shilmulo Tarot: compra destas cartas no lugar da biblioteca. */
  drawsFromHeld: (c: SimCard) => /draw one of these cards instead/i.test(cardText(c)),
  /** Aaron Fletcher: guarda até N equipamentos da mão ou das cinzas. */
  stashesEquipment: (c: SimCard) => Number(/put up to (\w+) equipment cards from your hand and\/or ash heap on/i.exec(cardText(c))?.[1]?.replace("three", "3").replace("two", "2") ?? 0) || 0,
  /** Blood Doll (fase de master) e Vessel (fase de desvirar): move 1 sangue entre o vampiro e o pool. Devolve a fase, ou -1. */
  bloodPoolPhase: (c: SimCard) => {
    const t = cardText(c);
    if (!/move 1 blood from this vampire to their pool or from their pool to this vampire/i.test(t)) return -1;
    return /during their unlock phase/i.test(t) ? 0 : 1;
  },
  /** Villein: move até 5 de sangue do vampiro para o pool. */
  bloodToPool: (c: SimCard) => Number(/move \d to (\d) blood from that vampire to your pool/i.exec(cardText(c))?.[1] ?? 0),
  /** The Parthenon */
  extraMaster: (c: SimCard) => /lock this card to get \+1 master phase action/i.test(cardText(c)),
  /** Fragment of the Book of Nod */
  lockDraw: (c: SimCard) => Number(/lock this card to draw (\d) cards/i.exec(cardText(c))?.[1] ?? 0),
  /** Information Highway */
  transfers: (c: SimCard) => Number(/(?:^|\.\s*|location\.\s*)\+(\d) transfers?/i.exec(cardText(c))?.[1] ?? 0),
  /** Monastery of Shadows e parecidas: +N no tamanho da mão. */
  handSize: (c: SimCard) => (/lock this card to get \+\d hand size/i.test(cardText(c)) ? 0 : Number(/(?:^|\.\s*)\+(\d) hand size/i.exec(cardText(c))?.[1] ?? 0)),
  /** Effective Management */
  cryptToUncontrolled: (c: SimCard) => /move the top card (?:from|of) your crypt to your uncontrolled region/i.test(cardText(c)),
  /** Tribute to the Master */
  tribute: (c: SimCard) => /move 1 blood from each ready vampire you control to your pool/i.test(cardText(c)),
  /** Cartas na mesa que viram (lock) por algum efeito. */
  locks: (c: SimCard) => /\block\b/i.test(cardText(c)),
};
