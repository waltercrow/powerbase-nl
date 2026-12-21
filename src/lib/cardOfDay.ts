// Carta do dia do Market Square: cartas cuja regra costuma gerar dúvida na mesa.
// Os textos seguem o texto oficial das cartas (lista de cartas da VEKN), explicados em português.

export type DayCard = { name: string; kind: string; rule: string };

export const DAY_CARDS: DayCard[] = [
  {
    name: "Deflection",
    kind: "Reação · Dominate",
    rule: "Só serve quando um servo está fazendo bleed em você, depois que você decidiu não bloquear. O vampiro que reage vira e o bleed muda de alvo para outro Matusalém, menos o dono de quem está agindo. O novo alvo ainda pode tentar bloquear. No nível superior o seu vampiro não vira.",
  },
  {
    name: "Telepathic Misdirection",
    kind: "Reação · Auspex",
    rule: "No nível básico ela só dá +1 de intercept. Quem redireciona o bleed é o nível superior, igual a Deflection: depois de você não bloquear, o vampiro que reage vira e o bleed vai para outro jogador, menos o dono de quem está agindo.",
  },
  {
    name: "Wake with Evening's Freshness",
    kind: "Reação",
    rule: "É jogada por um vampiro virado. Até o fim da ação ele pode jogar reações e tentar bloquear como se estivesse desvirado. A pegadinha: você só repõe essa carta na sua próxima fase de desvirar.",
  },
  {
    name: "Immortal Grapple",
    kind: "Combate · Potence",
    rule: "Só a curta distância e antes de escolher os golpes. Nessa rodada nenhum dos dois pode usar golpe que não seja hand strike. Isso inclui dodge e golpes que encerram o combate, que também não são hand strike.",
  },
  {
    name: "Govern the Unaligned",
    kind: "Ação · Dominate",
    rule: "Os dois níveis fazem coisas diferentes. No básico é um bleed com +2. No superior não é bleed: é uma ação com +1 de stealth que coloca 3 de sangue num vampiro mais novo da sua região não controlada.",
  },
  {
    name: "Freak Drive",
    kind: "Modificador de ação · Fortitude",
    rule: "Só depois que a ação termina, e desvira o vampiro. No básico a ação precisa ter dado certo. No superior é o contrário: só se a ação foi bloqueada.",
  },
  {
    name: "Sudden Reversal",
    kind: "Master · fora do turno",
    rule: "Cancela uma carta master que outro Matusalém está jogando, e ele não paga o custo. Como é jogada fora do seu turno, ela usa uma das ações da sua próxima fase de master.",
  },
  {
    name: "Direct Intervention",
    kind: "Master · fora do turno",
    rule: "Cancela uma carta de servo no momento em que é jogada, sem que o custo seja pago. Se era uma carta de ação, o servo nem chega a virar. Se era um golpe, ele escolhe outro golpe.",
  },
  {
    name: "Bum's Rush",
    kind: "Ação",
    rule: "É uma ação dirigida de entrar em combate com um servo, e quem age ganha 1 manobra opcional. Se o alvo bloquear, o combate acontece com quem bloqueou e a ação falha. Você só repõe a carta depois que a ação termina.",
  },
  {
    name: "Spying Mission",
    kind: "Modificador de ação · Obfuscate",
    rule: "No superior, quando o bleed daria certo, você escolhe não tirar pool: o bleed falha e a carta fica no vampiro. Na próxima vez que ele fizer um bleed com sucesso no mesmo jogador, a carta sai e o bleed ganha +2.",
  },
  {
    name: "Archon Investigation",
    kind: "Master · fora do turno",
    rule: "Só quando um servo está fazendo bleed de 4 ou mais em você, depois de você não bloquear. Custa 3 de pool e queima o servo que está agindo, então a ação não dá certo.",
  },
  {
    name: "Rötschreck",
    kind: "Master · fora do turno",
    rule: "Vai no vampiro quando um servo adversário tenta causar dano agravado nele, mesmo que o dano não chegue a acontecer. O combate acaba, o vampiro vira, vai para o torpor e não desvira normalmente. Na próxima fase de desvirar dele, a carta é queimada.",
  },
  {
    name: "Kine Resources Contested",
    kind: "Ação política",
    rule: "Você distribui 4 pontos entre dois ou mais Matusaléns. Se a votação passar, cada um queima 1 de pool por ponto que recebeu. Não dá para colocar os 4 pontos num jogador só.",
  },
  {
    name: "Concealed Weapon",
    kind: "Combate",
    rule: "Antes de escolher a distância, o servo se equipa com uma arma da sua mão, pagando o custo normal. A arma não pode custar 3 ou mais de pool nem causar dano agravado ou 4 ou mais de dano com o golpe normal.",
  },
  {
    name: "Taste of Vitae",
    kind: "Combate",
    rule: "Só no fim de uma rodada de combate. O seu vampiro ganha tanto sangue quanto o vampiro adversário perdeu por dano naquela rodada. Não serve para quem está sendo queimado ou indo para o torpor.",
  },
  {
    name: "Carrion Crows",
    kind: "Combate · Animalism",
    rule: "Jogada antes de escolher a distância, uma vez por combate. Não é um golpe: o servo adversário toma 1 de dano à distância a cada rodada, junto com os golpes normais. No superior são 2.",
  },
];

/** A carta do dia muda à meia-noite e segue a lista em ordem. */
export function cardOfDay(today: string): DayCard {
  const day = Math.floor(Date.parse(`${today}T12:00:00Z`) / 86_400_000);
  return DAY_CARDS[((day % DAY_CARDS.length) + DAY_CARDS.length) % DAY_CARDS.length];
}

/**
 * Endereço da imagem da carta no KRCG pelo nome (minúsculas, sem acento e só letras e números).
 * Vampiros levam o grupo no fim (ansong1) e "adv" se forem avançados, como no KRCG.
 */
export function cardArtUrl(name: string, crypt?: { group: string; adv?: boolean }): string {
  const moved = name.replace(/^(.*), (The|An|A)$/i, "$2 $1");
  const file = moved
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const suffix = crypt ? `${/^\d+$/.test(crypt.group) ? `g${crypt.group}` : ""}${crypt.adv ? "adv" : ""}` : "";
  return `https://static.krcg.org/card/${file}${suffix}.jpg`;
}
