// Conquistas e destaques de V:TES registrados pelo organizador no dia de jogo.
// Conquista: marco raro ou primeira vez. Cada jogador ganha uma vez só.
// Destaque: jogada marcante da noite. Pode se repetir, e serve para relembrar no fim do ano.

export type AwardKind = "conquista" | "destaque";
export type AwardDef = { key: string; kind: AwardKind; name: string; how: string; custom?: boolean; active?: boolean };

export const AWARDS: AwardDef[] = [
  { key: "varredura", kind: "conquista", name: "Varredura", how: "Fez os 5 VPs de uma mesa (sweep)" },
  { key: "retirada", kind: "conquista", name: "Retirada estratégica", how: "Saiu da mesa com Withdraw e levou o VP" },
  { key: "fio", kind: "conquista", name: "Por um fio", how: "Ganhou a mesa (GW) com 1 de pool" },
  { key: "lobo", kind: "conquista", name: "Lobo solitário", how: "Ganhou a mesa (GW) com um só vampiro em jogo a partida toda" },
  { key: "neofito", kind: "conquista", name: "Neófito", how: "Concluiu o curso de VTES da aba Aprender" },
  { key: "anciao_devorado", kind: "conquista", name: "Devorador de anciões", how: "Cometeu diablerie num vampiro de capacidade 10 ou mais" },

  { key: "dupla", kind: "destaque", name: "Dupla eliminação", how: "Eliminou dois Matusaléns no mesmo turno" },
  { key: "correnteza", kind: "destaque", name: "Contra a correnteza", how: "Eliminou o próprio predador" },
  { key: "amaranth", kind: "destaque", name: "Amaranth", how: "Cometeu diablerie" },
  { key: "cacada", kind: "destaque", name: "Caçada de sangue", how: "Um vampiro sobreviveu a uma Blood Hunt" },
  { key: "sangria", kind: "destaque", name: "Sangria monumental", how: "Sangrou 10 ou mais de pool numa só ação" },
  { key: "golpe", kind: "destaque", name: "Golpe parlamentar", how: "Aprovou uma votação que eliminou um Matusalém" },
  { key: "outro", kind: "destaque", name: "Lance da noite", how: "Outra jogada para lembrar (descreva no detalhe)" },
];

export const awardByKey = new Map(AWARDS.map((a) => [a.key, a]));
export const CONQUISTAS = AWARDS.filter((a) => a.kind === "conquista");
export const DESTAQUES = AWARDS.filter((a) => a.kind === "destaque");
