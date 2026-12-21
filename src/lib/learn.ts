import type { CardTypeKey } from "@/lib/vtesIcons";
// Conteúdo da tela Aprender: fases do turno, trilhas de lições e glossário.
// Termos seguem o livro de regras de 2024 (lock/unlock = virar/desvirar).

export type Seat = "voce" | "presa" | "predador" | "crossPresa" | "crossPredador";

export const SEATS: Record<Seat, { title: string; sub: string; text: string }> = {
  voce: {
    title: "Você",
    sub: "o seu lugar",
    text: "Você ataca a sua presa e se defende do seu predador. Quando a sua presa fica sem pool, ela sai da mesa e você ganha 1 VP e 6 de pool. Aí a presa dela vira a sua nova presa.",
  },
  presa: {
    title: "Presa",
    sub: "à sua esquerda · quem você ataca",
    text: "Seus bleeds vão nela. Os servos dela podem bloquear as ações que você faz contra ela e também as suas ações não dirigidas, como caçar ou recrutar.",
  },
  predador: {
    title: "Predador",
    sub: "à sua direita · quem ataca você",
    text: "É quem faz bleed em você. Você pode bloquear as ações dele contra você e também as ações não dirigidas dele. Se ele tirar você da mesa, é ele quem ganha o VP.",
  },
  crossPresa: {
    title: "Cross-table",
    sub: "presa da sua presa",
    text: "Não está do seu lado, então você não bloqueia as ações dele nem ele as suas, salvo se uma carta permitir. Mas ele entra no jogo quando alguém redireciona um bleed com Deflection, quando uma votação precisa de apoio ou quando vale um acordo contra quem está na frente.",
  },
  crossPredador: {
    title: "Cross-table",
    sub: "predador do seu predador",
    text: "Ele ataca o seu predador. Quanto mais pressão ele fizer, menos o seu predador consegue atacar você. Por isso às vezes vale ajudar o cross-table numa votação ou mandar um bleed redirecionado para outro lado.",
  },
};

export type Phase = {
  n: number;
  name: string;
  /** Nome da fase no livro de regras, em inglês. */
  en: string;
  short: string;
  title: string;
  /** O que você faz na fase, em passos curtos. */
  does: string[];
  /** Um cuidado que costuma pegar quem está começando. */
  watch?: string;
  actions?: { name: string; text: string; red?: boolean }[];
  exampleTitle: string;
  example: string[];
};

export const PHASES: Phase[] = [
  {
    n: 1,
    name: "Desvirar",
    en: "Unlock phase",
    short: "tudo volta a ficar pronto",
    title: "Começo do turno",
    does: [
      "Desvire todas as suas cartas viradas. Os vampiros que agiram no turno passado ficam prontos de novo.",
      "Resolva os efeitos que dizem \"durante a sua fase de desvirar\".",
      "Se você tem a Edge, pode ganhar 1 de pool do banco. A Edge continua com você.",
    ],
    watch: "Virar (lock) é girar a carta de lado. Um vampiro virado não faz ações, não bloqueia e não joga reações.",
    exampleTitle: "Exemplo de jogada",
    example: [
      "No turno passado o seu vampiro fez um bleed que deu certo, e você ganhou a Edge.",
      "Agora ele desvira e está pronto para agir de novo.",
      "Como você tem a Edge, ganha 1 de pool do banco: o seu pool sobe de 12 para 13. A Edge fica com você até outro jogador fazer um bleed que dê certo.",
    ],
  },
  {
    n: 2,
    name: "Master",
    en: "Master phase",
    short: "uma carta master",
    title: "A carta de estratégia do turno",
    does: [
      "Você tem 1 ação de master: jogue uma carta master da mão.",
      "Compre uma carta para repor, como sempre que joga uma carta.",
      "Se você jogou um master fora do turno desde o seu último turno, ele já gastou essa ação.",
    ],
    watch: "Muitos masters na mão travam o jogo, porque só sai um por turno. Teste isso em Meus decks, na aba Testar mão.",
    exampleTitle: "Exemplo de jogada",
    example: [
      "Você joga Blood Doll num vampiro seu e compra uma carta para repor.",
      "Nas próximas fases de master, pode passar 1 de sangue desse vampiro para o seu pool, ou do pool para ele.",
    ],
  },
  {
    n: 3,
    name: "Servos",
    en: "Minion phase",
    short: "seus vampiros agem",
    title: "Onde o jogo acontece",
    does: [
      "Cada servo desvirado (vampiro ou aliado) pode fazer uma ação. Ao agir, ele vira.",
      "Você escolhe a ação. As mais comuns estão nos botões abaixo.",
      "Os outros jogadores podem tentar bloquear. Se a ação for bloqueada, ela falha e os dois servos entram em combate.",
    ],
    watch: "Quem pode bloquear: numa ação dirigida, só os servos do alvo. Numa ação não dirigida, a sua presa e o seu predador. Para bloquear, o intercept precisa ser pelo menos igual ao stealth da ação.",
    actions: [
      { name: "Bleed", red: true, text: "Ação dirigida contra a sua presa, com bleed 1 se nada aumentar. Se não for bloqueada, a presa queima pool igual ao bleed e você ganha a Edge." },
      { name: "Caçar", text: "Ação não dirigida: o vampiro ganha 1 de sangue. É como ele se alimenta para pagar cartas e curar dano." },
      { name: "Votar", text: "Ação política com uma carta política: abre uma votação. Os vampiros com título dão votos, e algumas cartas também. Passa se tiver mais votos a favor do que contra." },
      { name: "Equipar", text: "O servo coloca um equipamento em jogo nele, como uma arma, pagando o custo da carta." },
      { name: "Recrutar aliado", text: "Coloca um aliado em jogo. O aliado é um servo novo, que faz ações e bloqueia como um vampiro." },
      { name: "Entrar em combate", text: "Com cartas como Bum's Rush, o servo ataca outro servo. Se o alvo bloquear, o combate é com quem bloqueou. Veja o combate passo a passo mais abaixo." },
    ],
    exampleTitle: "Exemplo de jogada · um bleed com Deflection",
    example: [
      "Você manda um vampiro fazer bleed na sua presa. Ele vira. Se der certo, ela perde 1 de pool.",
      "A sua presa decide não bloquear. Com um vampiro desvirado, ela joga Deflection e o vampiro dela vira.",
      "O bleed muda de alvo para outro jogador, menos você. Ela escolhe o cross-table.",
      "Agora é o cross-table quem pode tentar bloquear ou perder pool.",
    ],
  },
  {
    n: 4,
    name: "Influência",
    en: "Influence phase",
    short: "traga novos vampiros",
    title: "Preparar os próximos vampiros",
    does: [
      "Você tem 4 transferências por turno.",
      "Com 1 transferência, passe 1 de pool para um vampiro da sua região não controlada.",
      "Com 4 transferências e mais 1 de pool, traga uma carta nova da cripta para a região não controlada.",
      "Com 2 transferências, tire 1 de sangue de um vampiro da região não controlada e devolva ao seu pool.",
      "Quando o vampiro tem sangue igual à capacidade, ele entra em jogo.",
    ],
    watch: "No primeiro turno de cada um há menos transferências: o 1º jogador tem 1, o 2º tem 2 e o 3º tem 3. Do 4º em diante, todos têm 4.",
    exampleTitle: "Exemplo de jogada",
    example: [
      "Na sua região não controlada há um vampiro de capacidade 6 com 4 de sangue.",
      "Você usa 2 transferências: o seu pool cai de 27 para 25 e o vampiro chega a 6.",
      "Ele entra em jogo e já pode agir no seu próximo turno. Sobram 2 transferências para outro vampiro.",
    ],
  },
  {
    n: 5,
    name: "Descarte",
    en: "Discard phase",
    short: "troque uma carta",
    title: "Limpar a mão",
    does: [
      "Você pode descartar 1 carta da mão e comprar outra.",
      "Depois disso o seu turno acaba e a vez passa para a sua presa, à sua esquerda.",
    ],
    watch: "A mão tem 7 cartas. Descarte o que não vai usar tão cedo, como uma reação de uma disciplina que nenhum vampiro seu tem em jogo.",
    exampleTitle: "Exemplo de jogada",
    example: [
      "Você está com dois combates na mão e nenhum vampiro preparado para lutar.",
      "Você descarta um deles e compra outra carta.",
    ],
  },
];

/** Combate passo a passo (livro de regras de 2024). */
export const COMBAT_STEPS: { title: string; text: string; scene: string }[] = [
  {
    title: "Começa o combate",
    text: "Acontece quando uma ação é bloqueada, ou quando uma carta manda entrar em combate. Os dois servos se enfrentam em rodadas.",
    scene: "Seu vampiro foi bloqueado pelo vampiro da presa.",
  },
  {
    title: "Distância",
    text: "Cada rodada começa a curta distância. Com uma manobra, um servo pode ir para longa distância. Uma manobra cancela a outra.",
    scene: "O bloqueador tem uma arma de fogo e usa uma manobra para ir para longa distância.",
  },
  {
    title: "Golpes",
    text: "Cada servo escolhe um golpe: com a mão (dano igual à força, 1 para vampiros), com uma arma, dodge, encerrar o combate e outros. A longa distância, só golpes que alcançam a distância causam dano.",
    scene: "Seu vampiro escolhe golpe com a mão, mas a longa distância ele não alcança. O bloqueador atira.",
  },
  {
    title: "Dano",
    text: "Os golpes acontecem ao mesmo tempo. Um vampiro cura cada ponto de dano queimando 1 de sangue. Se não tiver sangue suficiente, vai para o torpor. Dano agravado não se cura com sangue.",
    scene: "Seu vampiro toma 2 de dano e queima 2 de sangue para curar.",
  },
  {
    title: "Press",
    text: "No fim da rodada, um press continua o combate por mais uma rodada; outro press pode cancelar. Sem press, o combate acaba.",
    scene: "Ninguém tem press. O combate acaba e a sua ação falhou, porque foi bloqueada.",
  },
];

export type Lesson = { title: string; text: string };
export type Track = { key: string; title: string; sub: string; tone: string; lessons: Lesson[] };

export const TRACKS: Track[] = [
  {
    key: "primeira",
    title: "Minha primeira partida",
    sub: "Objetivo, mesa, turno e como vencer.",
    tone: "red",
    lessons: [
      {
        title: "O objetivo",
        text: "Cada jogador é um Matusalém, um vampiro antigo que controla outros vampiros. Você tira jogadores da mesa zerando o pool da sua presa. Cada jogador tirado vale 1 VP para o predador dele, mais 6 de pool. O último a sobrar na mesa ganha mais 1 VP. Vence a mesa (GW) quem tiver mais VP, com pelo menos 2.",
      },
      {
        title: "A mesa",
        text: "A mesa costuma ter 4 ou 5 jogadores. A sua presa fica à esquerda e o seu predador à direita. Na mesa de 4, como no desenho, sobra um só jogador do outro lado: ele é ao mesmo tempo a presa da sua presa e o predador do seu predador.",
      },
      {
        title: "Como começa",
        text: "Cada jogador começa com 30 de pool, 4 cartas da cripta na região não controlada e 7 cartas na mão. Sempre que joga uma carta da mão, você compra outra para repor.",
      },
      {
        title: "O turno",
        text: "O turno tem 5 fases: desvirar, master, servos, influência e descarte. Toque em cada fase acima para ver o que acontece e um exemplo na mesa.",
      },
      {
        title: "Pool e sangue",
        text: "O pool é a sua vida e o seu dinheiro: paga cartas e a influência nos vampiros. O sangue fica nos vampiros: paga cartas com custo em sangue e cura dano. A capacidade é o máximo de sangue que o vampiro pode ter.",
      },
    ],
  },
  {
    key: "deck",
    title: "Montar meu deck",
    sub: "Cripta, biblioteca, grupos e proporções.",
    tone: "gold",
    lessons: [
      {
        title: "A cripta",
        text: "A cripta tem no mínimo 12 vampiros e eles precisam ser de no máximo dois grupos vizinhos, como 4 e 5. Escolha vampiros que compartilham disciplinas para que as suas cartas funcionem com qualquer um.",
      },
      {
        title: "A biblioteca",
        text: "A biblioteca tem de 60 a 90 cartas, sem limite de cópias, mas cartas banidas não entram. Em Meus decks a lista é conferida sozinha quando você importa.",
      },
      {
        title: "Disciplinas",
        text: "Na carta do vampiro a disciplina em minúsculas é inferior e em maiúsculas é superior. O nível superior libera o efeito mais forte da carta. Às vezes os dois níveis fazem coisas bem diferentes, como em Govern the Unaligned.",
      },
      {
        title: "Testar antes de jogar",
        text: "Uma boa lista abre com vampiros que usam as disciplinas das suas cartas e com ações para fazer no começo. Use a aba Testar mão em Meus decks: se muitas mãos vierem sem ação ou cheias de masters, ajuste as proporções.",
      },
    ],
  },
  {
    key: "melhor",
    title: "Jogar melhor",
    sub: "Arquétipos, política e acordos de mesa.",
    tone: "blue",
    lessons: [
      {
        title: "Arquétipos",
        text: "Stealth Bleed: ações com stealth alto para ninguém bloquear. Wall: muitos bloqueios e reações para segurar o predador. Rush: entra em combate para tirar os servos dos outros. Vote: ganha votações com vampiros de título. Toolbox: um pouco de tudo, adaptando à mesa.",
      },
      {
        title: "Política",
        text: "Numa votação todos podem votar, não só quem está do seu lado. Vampiros com título (como príncipe ou justicar) dão votos. Antes de votar, pense em quem ganha com o resultado.",
      },
      {
        title: "Acordos de mesa",
        text: "O VTES é um jogo de conversa. O cross-table pode ser o seu melhor aliado contra o predador. Um bleed redirecionado com Deflection muda quem está sob pressão na mesa.",
      },
      {
        title: "Ritmo",
        text: "Quando a sua presa sai, a presa dela vira a sua, e o seu predador continua o mesmo. Antes de tirar alguém, veja se você aguenta o próximo passo e se o seu predador não está prestes a tirar você.",
      },
    ],
  },
];

export const GLOSSARY: { term: string; text: string }[] = [
  { term: "Pool", text: "A sua vida e o seu dinheiro. Começa em 30. Quando chega a zero, você sai da mesa." },
  { term: "Sangue (blood)", text: "Fica nos vampiros. Paga cartas com custo em sangue e cura dano." },
  { term: "Capacidade", text: "O máximo de sangue que um vampiro pode ter, e o quanto ele custa para entrar em jogo." },
  { term: "Cripta", text: "O monte de vampiros do seu deck. Mínimo de 12 cartas." },
  { term: "Biblioteca", text: "O monte das outras cartas do deck. De 60 a 90 cartas." },
  { term: "Região não controlada", text: "Onde ficam os vampiros que você ainda está trazendo para o jogo com a influência." },
  { term: "Transferência", text: "Cada uma passa 1 de pool para um vampiro da região não controlada. Com 4 e mais 1 de pool, você traz uma carta da cripta." },
  { term: "Matusalém", text: "Cada jogador. Um vampiro antigo que controla os vampiros do seu deck." },
  { term: "Servo (minion)", text: "Vampiros e aliados: as cartas que fazem ações e bloqueiam." },
  { term: "Presa", text: "O jogador à sua esquerda. É quem você bleeda." },
  { term: "Predador", text: "O jogador à sua direita. É quem bleeda você." },
  { term: "Cross-table", text: "Os jogadores que não estão do seu lado na mesa de 5." },
  { term: "Bleed", text: "Ação dirigida contra a presa. Se não for bloqueada, ela queima pool igual ao bleed." },
  { term: "Stealth", text: "Dificulta o bloqueio. O intercept de quem bloqueia precisa ser pelo menos igual ao stealth." },
  { term: "Intercept", text: "Ajuda a bloquear. Precisa ser pelo menos igual ao stealth da ação." },
  { term: "Ação dirigida (D)", text: "Ação contra um alvo de outro jogador. Só os servos do alvo podem bloquear." },
  { term: "Virar / desvirar (lock / unlock)", text: "Ao agir o servo vira. Ele desvira na sua fase de desvirar. Para jogar reações e bloquear ele precisa estar desvirado." },
  { term: "Edge", text: "Você pega quando faz um bleed que dá certo. Na sua fase de desvirar, quem tem a Edge pode ganhar 1 de pool do banco. Numa votação, pode queimá-la para ter 1 voto." },
  { term: "Oust", text: "Tirar um jogador da mesa. O predador dele ganha 1 VP e 6 de pool." },
  { term: "VP", text: "Ponto de vitória. Vale 1 por jogador que você tira, mais 1 para o último que sobrar." },
  { term: "GW", text: "Vitória na mesa: quem tem mais VP, com pelo menos 2." },
  { term: "Inferior / superior", text: "Disciplina em minúsculas (inferior) ou maiúsculas (superior). O superior libera o efeito mais forte." },
  { term: "Master", text: "Carta de estratégia. Você joga uma por turno, na fase de master." },
  { term: "Fora do turno (out-of-turn)", text: "Master jogado no turno de outro jogador. Ele gasta a ação de master do seu próximo turno." },
  { term: "Reação", text: "Carta jogada por um vampiro desvirado durante a ação de outro jogador." },
  { term: "Modificador de ação", text: "Carta jogada pelo servo que está agindo, como +1 stealth ou +1 bleed." },
  { term: "Torpor", text: "Onde vai o vampiro que fica sem sangue para curar o dano. Lá ele só pode fazer a ação de sair do torpor (2 de sangue), ou esperar ser resgatado por outro vampiro." },
  { term: "Título", text: "Cargo do vampiro, como príncipe ou justicar. Dá votos nas votações." },
  { term: "Aliado (ally)", text: "Servo que não é vampiro. Entra com uma ação de recrutar, tem vida (life) em vez de sangue, age e bloqueia." },
  { term: "Lacaio (retainer)", text: "Ajudante colocado num servo com uma ação de empregar. Não age sozinho; dá bônus a quem o emprega." },
  { term: "Equipamento", text: "Arma, veículo ou item colocado num servo com uma ação de equipar." },
  { term: "Location", text: "Master que fica em jogo na sua frente e dá um efeito enquanto estiver lá." },
  { term: "Única (unique)", text: "Só pode haver uma em jogo. Se dois jogadores tiverem, ela fica disputada." },
  { term: "Evento", text: "Carta que muda as regras para a mesa toda." },
  { term: "Clã", text: "A família do vampiro, como Toreador ou Tremere. Algumas cartas pedem um clã." },
  { term: "Seita", text: "O grupo político do vampiro, como Camarilla, Sabbat, Anarch ou Laibon. Aparece no texto da carta." },
  { term: "Grupo", text: "A época do vampiro. A cripta só pode ter dois grupos vizinhos." },
  { term: "Disciplina", text: "Poder do vampiro. Cada carta de disciplina pede que o vampiro a tenha." },
  { term: "Cinzas (ash heap)", text: "A pilha de descarte: cartas jogadas, descartadas ou queimadas." },
  { term: "Queimar (burn)", text: "Mandar para as cinzas. Queimar pool ou sangue é perder essa quantidade." },
];

// ---------- Módulo "As cartas" ----------
// Exemplos com o texto oficial das cartas (lista de cartas da VEKN).

type Box = { top: string; left: string; width: string; height: string };
/** box: posição na imagem da carta (a mesma dos decks, do KRCG). alt: posição na carta montada, usada se a imagem não carregar. */
export type Spot = { key: string; label: string; text: string; box: Box; alt: Box };

export const VAMPIRE_EXAMPLE = {
  name: "Anson",
  clan: "Toreador",
  group: "1",
  capacity: 8,
  disciplines: ["aus", "dom", "CEL", "PRE"],
  art: "https://static.krcg.org/art/ansong1.webp",
  scan: "https://static.krcg.org/card/ansong1.jpg",
  text: "Camarilla Prince of Seattle: If Anson is ready during your master phase, you get two master phase actions (instead of one).",
};

export const VAMPIRE_SPOTS: Spot[] = [
  { key: "nome", label: "Nome", text: "O nome do vampiro. Cada vampiro é único: se dois jogadores tiverem o mesmo em jogo, ele fica disputado.", box: { top: "6%", left: "6%", width: "30%", height: "6.5%" }, alt: { top: "1%", left: "2%", width: "80%", height: "7.2%" } },
  { key: "cla", label: "Clã", text: "O símbolo do clã (aqui, Toreador). Muitas cartas pedem um clã para serem jogadas.", box: { top: "14%", left: "5.5%", width: "12%", height: "8%" }, alt: { top: "10%", left: "1%", width: "13%", height: "9.5%" } },
  { key: "disc", label: "Disciplinas", text: "Os poderes do vampiro. Em minúsculas (aus, dom) é o nível inferior; em maiúsculas (CEL, PRE) é o superior. Ele só joga cartas das disciplinas que tem.", box: { top: "60.5%", left: "5.5%", width: "12%", height: "29.5%" }, alt: { top: "56.5%", left: "1%", width: "13%", height: "36%" } },
  { key: "texto", label: "Texto", text: "Seita, título e habilidade especial. Aqui: Camarilla, príncipe de Seattle (o título dá votos) e a habilidade de ter duas ações de master.", box: { top: "78.5%", left: "20%", width: "65%", height: "14.5%" }, alt: { top: "80.5%", left: "18%", width: "68%", height: "16%" } },
  { key: "cap", label: "Capacidade", text: "Quanto custa em pool para trazer o vampiro e o máximo de sangue que ele pode ter. Vampiros mais caros costumam ser mais fortes.", box: { top: "87.3%", left: "84.5%", width: "10.5%", height: "7.4%" }, alt: { top: "90%", left: "86.5%", width: "13%", height: "8.5%" } },
  { key: "grupo", label: "Grupo", text: "A época do vampiro. A cripta do deck só pode ter vampiros de dois grupos vizinhos, como 1 e 2.", box: { top: "75%", left: "19.5%", width: "5%", height: "4%" }, alt: { top: "74.5%", left: "17.5%", width: "10%", height: "5%" } },
];

export const LIBRARY_EXAMPLE = {
  name: "Deflection",
  type: "Reaction",
  discipline: "Dominate",
  blood: 1,
  art: "https://static.krcg.org/art/deflection.webp",
  scan: "https://static.krcg.org/card/deflection.jpg",
  lines: [
    "Only usable if a minion is bleeding you, after blocks are declined.",
    "[dom] Lock this reacting vampire. Change the target of the bleed to another Methuselah other than the acting minion's controller (that Methuselah can attempt to block).",
    "[DOM] As above, but do not lock this vampire.",
  ],
};

export const LIBRARY_SPOTS: Spot[] = [
  { key: "nome", label: "Nome", text: "O nome da carta. O deck pode ter quantas cópias quiser, a não ser que a carta seja banida.", box: { top: "4.6%", left: "5%", width: "32%", height: "6%" }, alt: { top: "1%", left: "2%", width: "80%", height: "7.2%" } },
  { key: "tipo", label: "Tipo", text: "O símbolo do tipo diz quando a carta é jogada: aqui é uma reação, jogada durante a ação de outro jogador. Veja todos os tipos na próxima unidade.", box: { top: "14.4%", left: "5%", width: "12%", height: "10%" }, alt: { top: "12%", left: "1%", width: "13%", height: "9.5%" } },
  { key: "custo", label: "Custo", text: "O que você paga para jogar. Gota de sangue: sai do vampiro que joga a carta. Custo em pool: sai do seu pool. Sem símbolo, a carta é de graça.", box: { top: "78%", left: "5.5%", width: "10.5%", height: "12%" }, alt: { top: "81.5%", left: "1%", width: "13%", height: "14.5%" } },
  { key: "req", label: "Requisito", text: "A disciplina, o clã ou o título que o vampiro precisa ter para jogar a carta. Aqui: Dominate.", box: { top: "43.2%", left: "5%", width: "11.5%", height: "8.2%" }, alt: { top: "45%", left: "1%", width: "13%", height: "10%" } },
  { key: "texto", label: "Texto", text: "Primeiro vem quando a carta pode ser usada. Depois, uma linha para cada nível: [dom] é o efeito com a disciplina inferior e [DOM] com a superior. Você escolhe um dos dois, conforme o seu vampiro.", box: { top: "62.5%", left: "21.5%", width: "71.5%", height: "31%" }, alt: { top: "63%", left: "18%", width: "78%", height: "33.5%" } },
];

export const CARD_TYPES: { name: string; en: string; icon: CardTypeKey; text: string }[] = [
  { name: "Master", en: "Master", icon: "master", text: "Jogado na sua fase de master, um por turno. Alguns ficam em jogo, como as locations e as cartas que vão em cima de um vampiro." },
  { name: "Master fora do turno", en: "Out-of-turn master", icon: "master", text: "Um master jogado no turno de outro jogador, como Sudden Reversal. Ele gasta a ação de master do seu próximo turno." },
  { name: "Ação", en: "Action", icon: "action", text: "Usada por um servo como a ação dele na fase de servos. O servo vira ao agir. (D) no texto quer dizer ação dirigida." },
  { name: "Ação política", en: "Political action", icon: "political", text: "Uma ação que abre uma votação. Todos votam; passa se tiver mais votos a favor do que contra." },
  { name: "Aliado", en: "Ally", icon: "ally", text: "Um servo que não é vampiro, como um mago ou um carniçal. Entra em jogo com uma ação de recrutar. Tem vida (life) em vez de sangue, age e bloqueia." },
  { name: "Equipamento", en: "Equipment", icon: "equipment", text: "Colocado num servo com uma ação de equipar: armas, veículos e outros itens. Fica com o servo." },
  { name: "Lacaio", en: "Retainer", icon: "retainer", text: "Um ajudante colocado num servo com uma ação de empregar. Não age sozinho: dá bônus a quem o emprega, como +1 intercept." },
  { name: "Modificador de ação", en: "Action modifier", icon: "modifier", text: "Jogado pelo servo que está agindo, durante a ação dele: +1 stealth, +1 bleed e afins." },
  { name: "Reação", en: "Reaction", icon: "reaction", text: "Jogada por um vampiro seu desvirado durante a ação de outro jogador: +intercept para bloquear, redirecionar um bleed e afins." },
  { name: "Combate", en: "Combat", icon: "combat", text: "Jogada durante o combate: golpes, manobras, prevenção de dano e efeitos de rodada." },
  { name: "Evento", en: "Event", icon: "event", text: "Muda as regras para a mesa toda. Cada evento diz como entra e por quanto tempo fica." },
];

export const DISCIPLINES: { abbr: string; name: string }[] = [
  { abbr: "abo", name: "Abombwe" },
  { abbr: "ani", name: "Animalism" },
  { abbr: "aus", name: "Auspex" },
  { abbr: "cel", name: "Celerity" },
  { abbr: "chi", name: "Chimerstry" },
  { abbr: "dai", name: "Daimoinon" },
  { abbr: "dem", name: "Dementation" },
  { abbr: "dom", name: "Dominate" },
  { abbr: "for", name: "Fortitude" },
  { abbr: "mal", name: "Maleficia" },
  { abbr: "mel", name: "Melpominee" },
  { abbr: "myt", name: "Mytherceria" },
  { abbr: "nec", name: "Necromancy" },
  { abbr: "obe", name: "Obeah" },
  { abbr: "obf", name: "Obfuscate" },
  { abbr: "obl", name: "Oblivion" },
  { abbr: "obt", name: "Obtenebration" },
  { abbr: "pot", name: "Potence" },
  { abbr: "pre", name: "Presence" },
  { abbr: "pro", name: "Protean" },
  { abbr: "qui", name: "Quietus" },
  { abbr: "san", name: "Sanguinus" },
  { abbr: "ser", name: "Serpentis" },
  { abbr: "spi", name: "Spiritus" },
  { abbr: "str", name: "Striga" },
  { abbr: "tem", name: "Temporis" },
  { abbr: "thn", name: "Thanatosis" },
  { abbr: "tha", name: "Thaumaturgy" },
  { abbr: "val", name: "Valeren" },
  { abbr: "vic", name: "Vicissitude" },
  { abbr: "vis", name: "Visceratika" },
];
