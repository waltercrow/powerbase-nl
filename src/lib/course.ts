// Curso da aba Aprender: módulos em ordem, cada um com unidades curtas.
// Quem conclui todas as unidades ganha a conquista Neófito.
import { PHASES, TRACKS } from "./learn";

export type Unit =
  | { key: string; title: string; kind: "table" }
  | { key: string; title: string; kind: "phase"; phase: number }
  | { key: string; title: string; kind: "combat" }
  | { key: string; title: string; kind: "anatomy"; variant: "vampire" | "library" }
  | { key: string; title: string; kind: "types" }
  | { key: string; title: string; kind: "disciplines" }
  | { key: string; title: string; kind: "text"; text: string; fourTable?: boolean };

export type Module = { key: string; title: string; sub: string; units: Unit[] };

const lessons = (trackKey: string) => TRACKS.find((t) => t.key === trackKey)!.lessons;
const first = lessons("primeira");

export const COURSE: Module[] = [
  {
    key: "basico",
    title: "O básico",
    sub: "A mesa, o objetivo e como a partida começa.",
    units: [
      { key: "mesa", title: "Sente-se à mesa", kind: "table" },
      { key: "objetivo", title: first[0].title, kind: "text", text: first[0].text },
      { key: "mesa4", title: "Mesa de 4 jogadores", kind: "text", text: first[1].text, fourTable: true },
      { key: "comeco", title: first[2].title, kind: "text", text: first[2].text },
      { key: "pool", title: first[4].title, kind: "text", text: first[4].text },
    ],
  },
  {
    key: "cartas",
    title: "As cartas",
    sub: "Cripta e biblioteca, como ler cada carta e os tipos.",
    units: [
      {
        key: "dois-montes",
        title: "Cripta e biblioteca",
        kind: "text",
        text: "Todo deck tem dois montes. A cripta tem os vampiros: eles vêm para a região não controlada e entram em jogo com a influência. A biblioteca tem todas as outras cartas: é dela que sai a sua mão de 7. As costas das cartas são diferentes, então você nunca confunde os dois montes.",
      },
      { key: "ler-vampiro", title: "Como ler um vampiro", kind: "anatomy", variant: "vampire" },
      { key: "ler-biblioteca", title: "Como ler uma carta da biblioteca", kind: "anatomy", variant: "library" },
      { key: "tipos", title: "Os tipos de carta", kind: "types" },
      { key: "disciplinas", title: "Disciplinas", kind: "disciplines" },
    ],
  },
  {
    key: "turno",
    title: "O turno",
    sub: "As 5 fases, uma de cada vez.",
    units: PHASES.map((p, i) => ({ key: `fase${p.n}`, title: `${p.n}. ${p.name}`, kind: "phase" as const, phase: i })),
  },
  {
    key: "combate",
    title: "Combate",
    sub: "O que acontece quando uma ação é bloqueada.",
    units: [{ key: "combate", title: "Combate passo a passo", kind: "combat" }],
  },
  {
    key: "deck",
    title: "Montar meu deck",
    sub: "Cripta, biblioteca, disciplinas e testes.",
    units: lessons("deck").map((l, i) => ({ key: `deck${i + 1}`, title: l.title, kind: "text" as const, text: l.text })),
  },
  {
    key: "melhor",
    title: "Jogar melhor",
    sub: "Arquétipos, política e acordos de mesa.",
    units: lessons("melhor").map((l, i) => ({ key: `melhor${i + 1}`, title: l.title, kind: "text" as const, text: l.text })),
  },
];

export const ALL_UNITS: Unit[] = COURSE.flatMap((m) => m.units);
export const UNIT_KEYS = new Set(ALL_UNITS.map((u) => u.key));
