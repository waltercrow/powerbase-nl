// Regras da partida para o curso do Aprender: ações, bloqueio, torpor, política, fim de jogo,
// a partida guiada e a cola do turno. Conferido no livro de regras da VEKN (vekn.net/rulebook)
// e nas regras de torneio (vekn.net/tournament-rules).

export type ActionInfo = {
  key: string;
  name: string;
  en: string;
  cost: string;
  directed: boolean;
  stealth: number;
  target: string;
  result: string;
};

export const ACTIONS: ActionInfo[] = [
  { key: "bleed", name: "Bleed", en: "Bleed", cost: "Nenhum", directed: true, stealth: 0, target: "A sua presa", result: "A presa queima pool igual ao bleed (1, se nada aumentar) e você pega a Edge." },
  { key: "hunt", name: "Caçar", en: "Hunt", cost: "Nenhum", directed: false, stealth: 1, target: "Ninguém", result: "O vampiro ganha 1 de sangue. O que passar da capacidade volta para o banco." },
  { key: "equip", name: "Equipar", en: "Equip", cost: "O custo da carta", directed: false, stealth: 1, target: "Ninguém", result: "O equipamento (arma, veículo, item) fica com o servo." },
  { key: "employ", name: "Empregar lacaio", en: "Employ retainer", cost: "O custo da carta", directed: false, stealth: 1, target: "Ninguém", result: "O lacaio entra com a vida dele e fica com o servo." },
  { key: "recruit", name: "Recrutar aliado", en: "Recruit ally", cost: "O custo da carta", directed: false, stealth: 1, target: "Ninguém", result: "O aliado entra em jogo pronto, mas só pode agir a partir do próximo turno." },
  { key: "political", name: "Ação política", en: "Political action", cost: "O custo da carta", directed: false, stealth: 1, target: "Ninguém", result: "Começa uma votação. Cada vampiro faz no máximo uma ação política por turno." },
  { key: "leave", name: "Sair do torpor", en: "Leave torpor", cost: "2 de sangue", directed: false, stealth: 1, target: "Ninguém", result: "O vampiro sai do torpor e volta a ficar pronto." },
];

export const BLOCK_RULES = [
  "Numa ação dirigida, só os servos do jogador que é o alvo podem tentar bloquear.",
  "Numa ação não dirigida, a sua presa tenta primeiro e depois o seu predador. O cross-table não bloqueia.",
  "Só bloqueia um servo pronto e desvirado. O bloqueio dá certo se o intercept dele for pelo menos igual ao stealth da ação.",
  "Os dois começam com 0. Quem age só aumenta o stealth quando alguém tenta bloquear, e quem bloqueia só aumenta o intercept quando precisa.",
];

export const WHEN_BLOCKED = [
  "Quem bloqueou vira e os dois servos entram em combate.",
  "A ação falha: o custo não é pago e o efeito não acontece.",
  "Se a ação veio de uma carta, a carta vai para as cinzas.",
  "O servo que agiu continua virado.",
];

export type RulePage = {
  key: string;
  title: string;
  lead: string;
  sections: { h: string; items: string[] }[];
  example?: { title: string; lines: string[] };
  link?: { href: string; label: string };
  note?: string;
};

export const RULE_PAGES: Record<string, RulePage> = {
  torpor: {
    key: "torpor",
    title: "Torpor, resgate e diablerie",
    lead: "Um vampiro que perde o combate não morre de uma vez: ele vai para o torpor, um sono profundo de onde pode voltar.",
    sections: [
      {
        h: "Como o vampiro vai para o torpor",
        items: [
          "Cada ponto de dano custa 1 de sangue para curar.",
          "Se o vampiro não tem sangue para curar todo o dano, ele fica ferido e vai para o torpor. As cartas dele vão junto.",
          "Dano agravado (aggravated) não pode ser curado com sangue: manda para o torpor, a não ser que uma carta previna o dano.",
          "Um vampiro já ferido que leva dano agravado precisa queimar 1 de sangue por ponto para não ser destruído. Sem sangue, ele é queimado.",
        ],
      },
      {
        h: "O que ele pode fazer no torpor",
        items: [
          "Só a ação de sair do torpor, que custa 2 de sangue e tem +1 stealth.",
          "Não bloqueia, não joga reações e não vota.",
          "Ainda desvira na fase de desvirar.",
        ],
      },
      {
        h: "Resgatar um vampiro",
        items: [
          "Outro vampiro pronto pode fazer a ação de resgatar. Custa 2 de sangue, que podem ser divididos entre quem resgata e quem é resgatado.",
          "Se os dois são seus, a ação não é dirigida e tem +1 stealth. Se o vampiro no torpor é de outro jogador, ela é dirigida a ele e tem 0 de stealth.",
        ],
      },
      {
        h: "Diablerie",
        items: [
          "Um vampiro pronto pode beber um vampiro no torpor. Do mesmo dono, a ação não é dirigida (+1 stealth); de outro jogador, é dirigida (0 de stealth).",
          "Todo o sangue da vítima passa para quem fez a diablerie (o que passar da capacidade volta ao banco), e ele pode ficar com os equipamentos dela.",
          "A vítima é queimada com as cartas que tinha.",
          "Logo depois há uma votação automática, a caçada de sangue (blood hunt). Se passar, quem fez a diablerie também é queimado.",
        ],
      },
    ],
    example: {
      title: "Exemplo",
      lines: [
        "O seu vampiro tem 1 de sangue e leva 2 de dano no combate.",
        "Ele queima o único sangue para curar 1 ponto. O outro ponto fica sem cura, e ele vai para o torpor.",
        "No turno seguinte, outro vampiro seu faz a ação de resgatar, com +1 stealth. Ninguém bloqueia, e você paga os 2 de sangue com o sangue de quem resgatou.",
      ],
    },
  },
  politica: {
    key: "politica",
    title: "Política e votos",
    lead: "Algumas cartas são resolvidas na votação da mesa inteira. Quem tem vampiros com título manda mais.",
    sections: [
      {
        h: "Como começa",
        items: [
          "Um vampiro faz uma ação política com uma carta da mão. É uma ação não dirigida com +1 stealth.",
          "Se ninguém bloquear, ele escolhe os termos da carta (por exemplo, quem vai perder pool) e começa a votação, o referendum.",
          "Cada vampiro faz no máximo uma ação política por turno.",
        ],
      },
      {
        h: "Quem tem votos",
        items: [
          "Vampiros prontos com título: primogen 1 voto, príncipe ou barão 2, justicar 3, membro do Inner Circle 4.",
          "Quem tem a Edge pode queimá-la para ter 1 voto.",
          "Cada jogador pode jogar 1 carta de ação política da mão só para somar 1 voto.",
          "Vampiros no torpor não votam.",
        ],
      },
      {
        h: "O resultado",
        items: ["Passa se houver mais votos a favor do que contra.", "Empate não passa."],
      },
    ],
    example: {
      title: "Exemplo",
      lines: [
        "O seu príncipe faz uma ação política com uma carta que tira pool da sua presa. Ninguém bloqueia.",
        "Você tem 2 votos do príncipe e queima a Edge para ter mais 1: são 3 a favor.",
        "A sua presa tem um primogen (1 voto) e joga uma carta política da mão (mais 1): são 2 contra.",
        "Passa por 3 a 2.",
      ],
    },
  },
  fim: {
    key: "fim",
    title: "Fim de jogo e pontos",
    lead: "Você ganha pontos tirando a sua presa da mesa. A partida acaba quando sobra um jogador, ou quando o tempo acaba.",
    sections: [
      {
        h: "Tirar alguém da mesa (oust)",
        items: [
          "Quem fica sem pool sai da mesa. As cartas que ele controlava saem do jogo.",
          "O predador de quem saiu ganha 1 VP e 6 de pool, não importa quem tirou o jogador.",
          "A presa de quem saiu passa a ser a sua nova presa, e você passa a ser o predador dela.",
        ],
      },
      {
        h: "Quando a partida acaba",
        items: [
          "Quando sobra um só jogador. Ele ganha mais 1 VP.",
          "Em torneio, cada rodada tem pelo menos 2 horas. Se o tempo acabar, cada jogador que ainda está na mesa ganha meio VP.",
        ],
      },
      {
        h: "Quem vence a mesa",
        items: [
          "Vence a mesa (GW) quem tem mais VP, com pelo menos 2. Com empate, ninguém vence.",
          "As mesas de torneio são de 5 jogadores. Quando a conta não fecha, algumas mesas ficam com 4.",
        ],
      },
    ],
    example: {
      title: "Exemplo numa mesa de 5",
      lines: [
        "Você tira a sua presa: ganha 1 VP e 6 de pool, e a presa dela vira a sua presa.",
        "Depois, o seu predador é tirado por outro jogador. Quem ganha o VP é o predador dele, não quem fez o último bleed.",
        "O tempo acaba com você e mais dois na mesa: cada um ganha meio VP. Você termina com 1,5 VP; o maior total da mesa é 2 VP, de outro jogador, que vence a mesa.",
      ],
    },
  },
  "primeiro-deck": {
    key: "primeiro-deck",
    title: "Meu primeiro deck",
    lead: "Para começar não precisa montar nada: os decks prontos da Black Chantry, a editora do jogo, já vêm equilibrados.",
    sections: [
      {
        h: "Para a primeira partida: New Blood",
        items: [
          "Decks de 54 cartas feitos para aprender, mais simples que os de torneio.",
          "Há 14 clãs: Malkavian, Nosferatu, Toreador, Tremere, Ventrue, Banu Haqim, Brujah, Gangrel, Ministry, Hecata, Lasombra, Ravnos, Salubri e Tzimisce.",
        ],
      },
      {
        h: "Para jogar no grupo e em torneio: Fifth Edition",
        items: [
          "Os decks da Fifth Edition vêm com 12 vampiros na cripta e 77 cartas na biblioteca, prontos para jogar.",
          "Já estão no tamanho de torneio: cripta com pelo menos 12 cartas e biblioteca de 60 a 90.",
        ],
      },
      {
        h: "Depois",
        items: [
          "Troque cartas aos poucos, uma ideia por vez, e veja o que muda nas partidas.",
          "Importe o deck em Meus decks e use o Simular partida para treinar as primeiras mãos.",
        ],
      },
    ],
    link: { href: "/meus-decks?aba=testar", label: "Abrir o Simular partida" },
  },
};

export type WalkSeat = "voce" | "ana" | "bruno" | "carla";

export type WalkStep = {
  phase: string;
  title: string;
  text: string[];
  pools: Record<WalkSeat, number>;
  edge: WalkSeat;
  active: WalkSeat;
  blockers?: WalkSeat[];
};

export const WALK_SEATS: { key: WalkSeat; name: string; role: string }[] = [
  { key: "voce", name: "Você", role: "1º jogador" },
  { key: "ana", name: "Ana", role: "sua presa" },
  { key: "bruno", name: "Bruno", role: "cross-table" },
  { key: "carla", name: "Carla", role: "seu predador" },
];

const P = (voce: number, ana: number, bruno: number, carla: number) => ({ voce, ana, bruno, carla });

/** Um turno seu numa mesa de 4, do começo ao fim, e o que acontece nos turnos seguintes. */
export const WALK: WalkStep[] = [
  {
    phase: "Antes",
    title: "A mesa",
    text: [
      "Mesa de 4, no terceiro turno de cada um. Ana é a sua presa, Carla é o seu predador e Bruno fica do outro lado.",
      "Você tem dois vampiros em jogo, Anson e Gwendolyn, e a Edge, que ganhou com um bleed no turno passado.",
    ],
    pools: P(24, 22, 25, 20),
    edge: "voce",
    active: "voce",
  },
  {
    phase: "1. Desvirar",
    title: "Tudo pronto de novo",
    text: ["Anson e Gwendolyn desviram.", "Como você tem a Edge, ganha 1 de pool do banco: 24 vira 25. A Edge continua com você."],
    pools: P(25, 22, 25, 20),
    edge: "voce",
    active: "voce",
  },
  {
    phase: "2. Master",
    title: "Uma carta de master",
    text: ["Você joga um master da mão e compra outra carta para repor. Só cabe um master por turno, a não ser que uma carta dê outro."],
    pools: P(25, 22, 25, 20),
    edge: "voce",
    active: "voce",
  },
  {
    phase: "3. Servos",
    title: "Anson faz um bleed na Ana",
    text: [
      "Bleed é uma ação dirigida à sua presa: só os servos da Ana podem bloquear. Anson vira ao agir.",
      "Ana tem um vampiro desvirado e tenta bloquear. Os dois estão com 0, e 0 já basta para bloquear.",
      "Anson joga um modificador de ação com +1 stealth. Agora a Ana precisa de intercept 1.",
      "Ana joga uma reação com +1 intercept. Com 1 contra 1, o bloqueio dá certo.",
    ],
    pools: P(25, 22, 25, 20),
    edge: "voce",
    active: "voce",
    blockers: ["ana"],
  },
  {
    phase: "Combate",
    title: "O bleed falhou",
    text: [
      "O vampiro da Ana vira e os dois entram em combate, a curta distância.",
      "Cada um dá um golpe com a mão: 1 de dano. Cada um queima 1 de sangue para curar.",
      "Ninguém tem press, e o combate acaba. Como foi bloqueado, o bleed não acontece: a Ana não perde pool e a Edge fica com você.",
    ],
    pools: P(25, 22, 25, 20),
    edge: "voce",
    active: "voce",
  },
  {
    phase: "3. Servos",
    title: "Gwendolyn vai caçar",
    text: [
      "Caçar é uma ação não dirigida, com +1 stealth. Quem pode bloquear: a Ana (sua presa) primeiro, depois a Carla (seu predador). O Bruno não.",
      "O vampiro da Ana já está virado do combate. A Carla não tem intercept e deixa passar.",
      "Gwendolyn ganha 1 de sangue.",
    ],
    pools: P(25, 22, 25, 20),
    edge: "voce",
    active: "voce",
    blockers: ["ana", "carla"],
  },
  {
    phase: "4. Influência",
    title: "Um vampiro novo entra",
    text: [
      "Você tem 4 transferências. Na região não controlada há um vampiro de capacidade 7 com 4 de sangue.",
      "3 transferências passam 3 de pool para ele. Com 7 de sangue, ele entra em jogo desvirado.",
      "A última transferência põe 1 de pool em outro vampiro da região não controlada. O seu pool vai de 25 para 21.",
    ],
    pools: P(21, 22, 25, 20),
    edge: "voce",
    active: "voce",
  },
  {
    phase: "5. Descarte",
    title: "Limpar a mão",
    text: ["Você descarta uma carta de combate que não vai usar e compra outra. A vez passa para a Ana, à sua esquerda."],
    pools: P(21, 22, 25, 20),
    edge: "voce",
    active: "voce",
  },
  {
    phase: "Turno da Ana",
    title: "A Ana pega a Edge",
    text: ["A Ana faz um bleed de 2 no Bruno, a presa dela. Ninguém bloqueia: o Bruno vai de 25 para 23 e a Ana pega a Edge, que sai de você."],
    pools: P(21, 22, 23, 20),
    edge: "ana",
    active: "ana",
    blockers: ["bruno"],
  },
  {
    phase: "Turno da Carla",
    title: "Você bloqueia o seu predador",
    text: [
      "Depois do Bruno, joga a Carla. Ela faz um bleed de 3 em você.",
      "Anson e Gwendolyn agiram e estão virados. Mas o vampiro que entrou na influência está desvirado: ele bloqueia com 0 de intercept contra 0 de stealth.",
      "O bleed falha e o seu pool continua em 21. É por isso que vale ter alguém desvirado no fim do turno.",
    ],
    pools: P(21, 22, 23, 20),
    edge: "ana",
    active: "carla",
    blockers: ["voce"],
  },
];

export const CHEAT = {
  turn: [
    { n: "1", name: "Desvirar", text: "Desvire tudo. Com a Edge, ganhe 1 de pool." },
    { n: "2", name: "Master", text: "Jogue 1 master. Compre para repor." },
    { n: "3", name: "Servos", text: "Cada servo desvirado pode fazer uma ação e vira." },
    { n: "4", name: "Influência", text: "4 transferências: 1 de pool num vampiro (1), trazer da cripta (4 + 1 pool)." },
    { n: "5", name: "Descarte", text: "Descarte 1 carta e compre outra." },
  ],
  block: [
    "Dirigida: só o alvo bloqueia.",
    "Não dirigida: presa, depois predador.",
    "Bloqueia se intercept ≥ stealth.",
    "Bloqueada: combate, a ação falha.",
  ],
  combat: ["Distância (manobras)", "Golpes ao mesmo tempo", "Dano: 1 de sangue cura 1", "Press para outra rodada"],
  other: [
    "Torpor: sair custa 2 de sangue (+1 stealth).",
    "Votos: primogen 1, príncipe/barão 2, justicar 3, Inner Circle 4, Edge 1.",
    "Oust: o predador ganha 1 VP e 6 de pool.",
    "GW: mais VP na mesa, com pelo menos 2.",
  ],
};
