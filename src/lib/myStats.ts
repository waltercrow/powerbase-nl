// Estatísticas pessoais: o meta dos meus decks, contra quais arquétipos eu vou bem ou mal,
// em que lugar da mesa rendo mais, quem me elimina e o que está funcionando ou travando.

export type MyDay = { gameDayId: number; date: string; tables: number; vp: number; gw: number; tp: number; deckId: number | null; deckName: string | null; archetype: string | null };
export type MyTable = {
  gameDayId: number;
  date: string;
  /** Partida da noite (para pôr as mesas do mesmo dia em ordem). */
  round?: number;
  /** Como o campeão venceu esta mesa (bleed, combate, voto, tempo, outro). */
  winMethod?: string | null;
  seat: number;
  size: number;
  vp: number;
  won: boolean;
  /** Minutos na mesa até ser eliminado (vazio: não saiu, ou a mesa não usou o relógio). */
  minutesAlive: number | null;
  ousted: boolean;
  oustedBy: number | null;
  /** Minutos de jogo até o meu primeiro VP (vazio: sem VP por eliminação, ou mesa sem relógio). */
  firstVpMin?: number | null;
  /** Duração da mesa em minutos (vazio: mesa sem relógio). */
  tableMin?: number | null;
  /** Quem eu eliminei nesta mesa. */
  ousts: number[];
  deckId: number | null;
  deckName: string | null;
  opponents: { playerId: number; archetype: string | null }[];
};

export type Line = { key: string; label: string; tables: number; share: number; winRate: number; avgVp: number; extra?: string };
export type Insight = { kind: "ok" | "warn"; text: string };

const MIN = 3;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const vpFmt = (x: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function lines(groups: Map<string, { label: string; tables: number; gw: number; vp: number; extra?: string }>): Line[] {
  const total = [...groups.values()].reduce((s, g) => s + g.tables, 0);
  return [...groups.entries()]
    .map(([key, g]) => ({ key, label: g.label, tables: g.tables, share: total ? g.tables / total : 0, winRate: g.tables ? g.gw / g.tables : 0, avgVp: g.tables ? g.vp / g.tables : 0, extra: g.extra }))
    .sort((a, b) => b.tables - a.tables || b.winRate - a.winRate);
}
function add(m: Map<string, { label: string; tables: number; gw: number; vp: number }>, key: string, label: string, tables: number, gw: number, vp: number) {
  const g = m.get(key) ?? { label, tables: 0, gw: 0, vp: 0 };
  g.tables += tables;
  g.gw += gw;
  g.vp += vp;
  m.set(key, g);
}

export type Timing = {
  clocked: number;
  ousted: number;
  avgOut: number | null;
  survivedRate: number | null;
  phases: { early: number; mid: number; late: number };
  avgFirstVp: number | null;
  avgClose: number | null;
  avgTable: number | null;
  notes: Insight[];
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Diagnóstico de tempo de mesa: quando o jogador costuma sair, quanto demora para o primeiro VP
 * e quanto leva do primeiro VP até fechar a mesa. Só mesas que usaram o relógio.
 */
export function computeTiming(tables: MyTable[]): Timing {
  const clocked = tables.filter((t) => t.tableMin != null && t.tableMin > 0);
  const outs = clocked.filter((t) => t.ousted && t.minutesAlive != null);
  const phases = { early: 0, mid: 0, late: 0 };
  for (const t of outs) {
    const f = t.minutesAlive! / t.tableMin!;
    if (f < 1 / 3) phases.early++;
    else if (f < 2 / 3) phases.mid++;
    else phases.late++;
  }
  const firstVps = clocked.filter((t) => t.firstVpMin != null).map((t) => t.firstVpMin!);
  const closes = clocked.filter((t) => t.won && t.firstVpMin != null).map((t) => Math.max(0, t.tableMin! - t.firstVpMin!));
  const avgOut = avg(outs.map((t) => t.minutesAlive!));
  const avgTable = avg(clocked.map((t) => t.tableMin!));
  const survivedRate = clocked.length ? clocked.filter((t) => !t.ousted).length / clocked.length : null;
  const avgFirstVp = avg(firstVps);
  const avgClose = avg(closes);
  const notes: Insight[] = [];
  const m = (x: number) => `${Math.round(x)} min`;
  if (clocked.length >= MIN) {
    if (outs.length >= 2 && phases.early / outs.length >= 0.5)
      notes.push({ kind: "warn", text: `Metade ou mais das suas eliminações acontece no primeiro terço da partida (média de ${m(avgOut!)} na mesa). O deck está chegando exposto: vale mais defesa, intercept ou pool no começo.` });
    else if (outs.length >= 2 && phases.late / outs.length >= 0.5)
      notes.push({ kind: "ok", text: `Quando você sai, costuma ser no fim (último terço da partida). O deck aguenta a pressão; falta converter em VP antes.` });
    if (survivedRate != null && survivedRate >= 0.6) notes.push({ kind: "ok", text: `Você chega até o fim em ${pct(survivedRate)} das mesas com relógio.` });
    if (avgFirstVp != null && avgTable != null && firstVps.length >= 2) {
      if (avgFirstVp <= avgTable / 3) notes.push({ kind: "ok", text: `Você pega o primeiro VP cedo: ${m(avgFirstVp)} de jogo, em média. Começo agressivo funcionando.` });
      else if (avgFirstVp >= (avgTable * 2) / 3) notes.push({ kind: "warn", text: `O primeiro VP demora: ${m(avgFirstVp)} de jogo, em média. O deck arranca devagar; a presa tem tempo de se montar.` });
    }
    if (avgClose != null && closes.length >= 2)
      notes.push({ kind: avgClose <= 30 ? "ok" : "warn", text: avgClose <= 30 ? `Depois do primeiro VP, você fecha a mesa rápido: ${m(avgClose)} até o GW.` : `Do primeiro VP até o GW você leva ${m(avgClose)}. Vale pensar em como acelerar o fim da partida.` });
    if (firstVps.length === 0 && clocked.length >= MIN) notes.push({ kind: "warn", text: "Nas mesas com relógio você ainda não eliminou ninguém. O VP tem vindo só do tempo esgotado." });
  }
  return { clocked: clocked.length, ousted: outs.length, avgOut, survivedRate, phases, avgFirstVp, avgClose, avgTable, notes };
}

export function computeMyStats(days: MyDay[], tables: MyTable[], nameOf: (id: number) => string) {
  const total = { days: days.length, tables: days.reduce((n, d) => n + d.tables, 0), gw: days.reduce((n, d) => n + d.gw, 0), vp: days.reduce((n, d) => n + d.vp, 0), tp: days.reduce((n, d) => n + d.tp, 0) };
  const winRate = total.tables ? total.gw / total.tables : 0;
  const avgVp = total.tables ? total.vp / total.tables : 0;

  // Meus decks: soma dos dias (bate com o leaderboard).
  const byDeck = new Map<string, { label: string; tables: number; gw: number; vp: number; extra?: string }>();
  for (const d of days) add(byDeck, d.deckId ? `d${d.deckId}` : "sem", d.deckName ?? "Sem deck informado", d.tables, d.gw, d.vp);
  // Tempo médio até sair, por deck (só mesas com relógio).
  const alive = new Map<string, number[]>();
  for (const t of tables) if (t.minutesAlive != null) alive.set(t.deckId ? `d${t.deckId}` : "sem", [...(alive.get(t.deckId ? `d${t.deckId}` : "sem") ?? []), t.minutesAlive]);
  for (const [k, list] of alive) {
    const g = byDeck.get(k);
    if (g && list.length) g.extra = `sai em ~${Math.round(list.reduce((a, b) => a + b, 0) / list.length)} min`;
  }
  const decks = lines(byDeck);

  // Arquétipos que eu enfrentei (cada oponente com arquétipo conta uma vez por mesa).
  const vs = new Map<string, { label: string; tables: number; gw: number; vp: number }>();
  for (const t of tables) {
    const seen = new Set<string>();
    for (const o of t.opponents) {
      const a = o.archetype?.trim();
      if (!a || seen.has(a)) continue;
      seen.add(a);
      add(vs, a, a, 1, t.won ? 1 : 0, t.vp);
    }
  }
  const versus = lines(vs);

  const bySeat = new Map<string, { label: string; tables: number; gw: number; vp: number }>();
  for (const t of tables) add(bySeat, String(t.seat), `${t.seat}º lugar`, 1, t.won ? 1 : 0, t.vp);
  const seats = lines(bySeat).sort((a, b) => Number(a.key) - Number(b.key));

  const count = (ids: number[]) => {
    const m = new Map<number, number>();
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ playerId: id, name: nameOf(id), n }));
  };
  const nemesis = count(tables.filter((t) => t.oustedBy != null).map((t) => t.oustedBy!)).slice(0, 3);
  const prey = count(tables.flatMap((t) => t.ousts)).slice(0, 3);

  // Forma: os últimos 5 dias contra a média do período.
  const recent = [...days].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const recentTables = recent.reduce((n, d) => n + d.tables, 0);
  const form = { days: recent.length, tables: recentTables, winRate: recentTables ? recent.reduce((n, d) => n + d.gw, 0) / recentTables : 0 };

  const insights: Insight[] = [];
  const enough = (l: Line) => l.tables >= MIN;
  const realDecks = decks.filter((d) => d.key !== "sem" && enough(d));
  const bestDeck = [...realDecks].sort((a, b) => b.winRate - a.winRate || b.avgVp - a.avgVp)[0];
  const worstDeck = [...realDecks].sort((a, b) => a.winRate - b.winRate || a.avgVp - b.avgVp)[0];
  if (bestDeck && bestDeck.winRate > winRate) insights.push({ kind: "ok", text: `${bestDeck.label} está funcionando: ${pct(bestDeck.winRate)} de vitória em ${bestDeck.tables} mesas, acima da sua média de ${pct(winRate)}.` });
  if (worstDeck && worstDeck !== bestDeck && worstDeck.winRate < winRate)
    insights.push({ kind: "warn", text: `${worstDeck.label} está travando: ${pct(worstDeck.winRate)} de vitória e ${vpFmt(worstDeck.avgVp)} VP por mesa em ${worstDeck.tables} mesas.` });
  const vsOk = versus.filter(enough);
  const hard = [...vsOk].sort((a, b) => a.winRate - b.winRate || a.avgVp - b.avgVp)[0];
  const easy = [...vsOk].sort((a, b) => b.winRate - a.winRate || b.avgVp - a.avgVp)[0];
  if (hard && hard.winRate < winRate) insights.push({ kind: "warn", text: `Contra ${hard.label} você vence ${pct(hard.winRate)} das mesas (${hard.tables} mesas). Vale rever como seu deck lida com esse arquétipo.` });
  if (easy && easy !== hard && easy.winRate > winRate) insights.push({ kind: "ok", text: `Quando tem ${easy.label} na mesa, você vence ${pct(easy.winRate)} (${easy.tables} mesas).` });
  const seatOk = seats.filter(enough);
  const bestSeat = [...seatOk].sort((a, b) => b.winRate - a.winRate || b.avgVp - a.avgVp)[0];
  const worstSeat = [...seatOk].sort((a, b) => a.winRate - b.winRate || a.avgVp - b.avgVp)[0];
  if (bestSeat && worstSeat && bestSeat !== worstSeat && bestSeat.winRate - worstSeat.winRate >= 0.15)
    insights.push({ kind: "ok", text: `Seu melhor lugar é o ${bestSeat.label} (${pct(bestSeat.winRate)} de vitória). No ${worstSeat.label} cai para ${pct(worstSeat.winRate)}.` });
  if (nemesis[0] && nemesis[0].n >= 2) insights.push({ kind: "warn", text: `${nemesis[0].name} já te eliminou ${nemesis[0].n} vezes.` });
  const fast = decks.filter((d) => d.extra && enough(d)).sort((a, b) => Number(/\d+/.exec(a.extra!)![0]) - Number(/\d+/.exec(b.extra!)![0]))[0];
  if (fast && Number(/\d+/.exec(fast.extra!)![0]) < 45) insights.push({ kind: "warn", text: `Com ${fast.label} você ${fast.extra!.replace("sai em ~", "costuma sair em ")} quando é eliminado. Falta defesa no começo da partida.` });
  if (form.tables >= MIN && total.tables > form.tables) {
    const diff = form.winRate - winRate;
    if (diff >= 0.15) insights.push({ kind: "ok", text: `Fase boa: nos últimos ${form.days} dias você venceu ${pct(form.winRate)} das mesas.` });
    else if (diff <= -0.15) insights.push({ kind: "warn", text: `Fase difícil: nos últimos ${form.days} dias você venceu ${pct(form.winRate)} das mesas, abaixo da sua média.` });
  }

  return { total: { ...total, winRate, avgVp }, decks, versus, seats, nemesis, prey, form, insights, timing: computeTiming(tables) };
}
