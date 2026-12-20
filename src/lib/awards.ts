// Conquistas de jogadas marcantes de V:TES. Quem entrega é o organizador, no dia de jogo.

export type AwardDef = { key: string; name: string; how: string };

export const AWARDS: AwardDef[] = [
  { key: "varredura", name: "Varredura", how: "Fez os 5 VPs de uma mesa (sweep)" },
  { key: "dupla", name: "Dupla eliminação", how: "Eliminou dois Matusaléns no mesmo turno" },
  { key: "correnteza", name: "Contra a correnteza", how: "Eliminou o próprio predador" },
  { key: "retirada", name: "Retirada estratégica", how: "Saiu da mesa com Withdraw e levou o VP" },
  { key: "amaranth", name: "Amaranth", how: "Cometeu diablerie num vampiro de outro Matusalém" },
  { key: "cacada", name: "Caçada de sangue", how: "Um vampiro seu sobreviveu a uma Blood Hunt" },
  { key: "sangria", name: "Sangria monumental", how: "Sangrou 10 ou mais de pool numa só ação" },
  { key: "golpe", name: "Golpe parlamentar", how: "Aprovou uma votação que eliminou um Matusalém" },
  { key: "fio", name: "Por um fio", how: "Ganhou a mesa (GW) com 1 de pool" },
];

export const awardByKey = new Map(AWARDS.map((a) => [a.key, a]));
