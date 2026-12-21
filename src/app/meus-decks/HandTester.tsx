"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CardArt } from "@/components/CardArt";
import { VtesIcon } from "@/components/VtesIcon";
import { discIcon, typeIcon, typeKeys } from "@/lib/vtesIcons";
import { anarchCost, canMerge, fx, isAdvanced, isAdvancedCard, isAnarch, isOutOfTurn, isTitled, isTrifle, isUnique, kindOf } from "@/lib/simRules";

export type TestCrypt = { id: number; name: string; count: number; capacity: number | null; disciplines: string[]; img: string; clan?: string; text?: string; adv?: boolean; group?: string };
export type TestLib = { id: number; name: string; count: number; types: string[]; img: string; poolCost?: number; clan?: string; text?: string };

type Card<T> = T & { key: number };
type Lib = Card<TestLib>;
/** Carta embaixo de um servo (equipamento, lacaio, master). held: cartas guardadas nela (Shilmulo Tarot, Aaron Fletcher). */
type Gear = Lib & { used?: boolean; held?: Lib[] };
type Vamp = Card<TestCrypt> & { blood: number; locked?: boolean; anarch?: boolean; under?: Card<TestCrypt>[]; gear: Gear[] };
type Ally = Lib & { locked?: boolean; gear: Gear[]; held?: Lib[] };
type Perm = Lib & { locked?: boolean };
type Totals = { hands: number; noAction: number; withReaction: number; masters: number; opened: Record<string, number>; caps?: number[][] };

/** Escolha pendente de quem usa/recebe a carta. from: a carta estava guardada num aliado (Aaron Fletcher). */
type Pick = { card: Lib; from?: number };
/** Cartas a tirar da mão: para o fundo da biblioteca (Heart of Nizchetus) ou para as cinzas (descartar até o limite). */
type Trim = { to: "bottom" | "ash"; n: number };

const PHASES = [
  { name: "Desvirar", tip: "Seus servos desviram. Efeitos desta fase (Heart of Nizchetus, Shilmulo Tarot, Vessel) aparecem como botões nas cartas." },
  { name: "Master", tip: "Jogue 1 master tocando nele na mão. Trifles dão mais uma ação de master. Locais e masters em jogo ficam na mesa." },
  { name: "Servos", tip: "Cada servo desvirado pode agir: toque numa carta de ação, equipamento, lacaio ou aliado, ou use Bleed, Caçar e Virar anarch." },
  { name: "Influência", tip: "Transferências: +1 sangue custa 1. Trazer da cripta custa 4 e 1 de pool. Mesclar a versão avançada custa 4 e 1 de pool." },
  { name: "Descarte", tip: "Se quiser, toque numa carta para descartar e comprar outra." },
];
const TYPE_PT: Record<string, string> = {
  Master: "Master",
  Action: "Ação",
  "Action Modifier": "Modificador",
  Reaction: "Reação",
  Combat: "Combate",
  Political: "Política",
  "Political Action": "Política",
  Ally: "Aliado",
  Retainer: "Lacaio",
  Equipment: "Equipamento",
  Event: "Evento",
};
const typeLabel = (types: string[]) => types.map((t) => TYPE_PT[t] ?? t).join(" / ");
const has = (c: TestLib, t: string) => c.types.includes(t);
const isAction = (c: TestLib) => c.types.some((t) => t === "Action" || t === "Political Action" || t === "Ally" || t === "Retainer" || t === "Equipment");
const EMPTY: Totals = { hands: 0, noAction: 0, withReaction: 0, masters: 0, opened: {} };
const START_POOL = 30;
const HAND = 7;

/** Transferências no turno: no primeiro turno o 1º jogador tem 1, o 2º tem 2, o 3º tem 3; depois todos têm 4. */
const transfersFor = (seat: number, turn: number) => (turn === 1 ? Math.min(seat, 4) : 4);

/** Em que turno cada vampiro entra em jogo, pondo as transferências sempre no mais barato primeiro. */
export function influenceTurns(caps: number[], seat: number, maxTurns = 15): number[] {
  const need = caps.filter((c) => c > 0).sort((a, b) => a - b);
  const out: number[] = [];
  let i = 0;
  let filled = 0;
  for (let turn = 1; turn <= maxTurns && i < need.length; turn++) {
    let t = transfersFor(seat, turn);
    while (t > 0 && i < need.length) {
      const put = Math.min(t, need[i] - filled);
      filled += put;
      t -= put;
      if (filled === need[i]) {
        out.push(turn);
        i += 1;
        filled = 0;
      }
    }
  }
  return out;
}

function expand<T extends { count: number }>(list: T[], start = 0): Card<T>[] {
  let key = start;
  return list.flatMap((c) => Array.from({ length: c.count }, () => ({ ...c, key: key++ })));
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "–");
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Game = {
  turn: number;
  phase: number;
  pool: number;
  transfers: number;
  /** Ações de master que ainda restam neste turno. */
  masters: number;
  discardUsed: boolean;
  crypt: Card<TestCrypt>[];
  uncontrolled: Vamp[];
  ready: Vamp[];
  allies: Ally[];
  /** Locais e masters que ficam em jogo. */
  table: Perm[];
  library: Lib[];
  hand: Lib[];
  ash: Lib[];
  fresh: number | null;
  log: string[];
  /** Capacidade dos 4 vampiros do começo, para a previsão. */
  startCaps: number[];
  pick: Pick | null;
  /** Compras esperando a escolha: biblioteca ou uma carta do Shilmulo Tarot. */
  draws: number;
  trim: Trim | null;
  /** Aliado esperando equipamentos (Aaron Fletcher). */
  stash: { key: number; left: number } | null;
};

/** Servos (vampiros e aliados) têm chaves de grupos diferentes; o alvo é "v12" ou "a3". */
type Target = `v${number}` | `a${number}`;

/** Simulador de partida solo: começa com 4 vampiros e 7 cartas e vai rodando os turnos com as 5 fases. */
export function HandTester({ deckId, crypt, library }: { deckId: number; crypt: TestCrypt[]; library: TestLib[] }) {
  const cryptCards = useMemo(() => expand(crypt), [crypt]);
  const libCards = useMemo(() => expand(library, 10000), [library]);
  const storeKey = `pb-mao-${deckId}`;
  const [seat, setSeat] = useState(3);
  const [totals, setTotals] = useState<Totals>(EMPTY);
  const [g, setG] = useState<Game | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const mainDisc = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of crypt) for (const d of new Set(c.disciplines.map((x) => x.toLowerCase()))) n.set(d, (n.get(d) ?? 0) + c.count);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d]) => d);
  }, [crypt]);

  const toVamp = (c: Card<TestCrypt>): Vamp => ({ ...c, blood: 0, gear: [], anarch: isAnarch(c) });

  const newGame = (seatNow = seat) => {
    const cr = shuffle(cryptCards);
    const lib = shuffle(libCards);
    const start = cr.slice(0, 4);
    const hand = lib.slice(0, HAND);
    setOpen(null);
    setG({
      turn: 1,
      phase: 0,
      pool: START_POOL,
      transfers: transfersFor(seatNow, 1),
      masters: 1,
      discardUsed: false,
      crypt: cr.slice(4),
      uncontrolled: start.map(toVamp),
      ready: [],
      allies: [],
      table: [],
      library: lib.slice(HAND),
      hand,
      ash: [],
      fresh: null,
      startCaps: start.map((v) => v.capacity ?? 0),
      pick: null,
      draws: 0,
      trim: null,
      stash: null,
      log: [`Partida nova: você é o ${seatNow}º jogador. 30 de pool, 4 vampiros na região não controlada e 7 cartas na mão.`],
    });
    setTotals((prev) => {
      const discs = new Set(start.flatMap((v) => v.disciplines.map((d) => d.toLowerCase())));
      const opened = { ...prev.opened };
      for (const d of mainDisc) if (discs.has(d)) opened[d] = (opened[d] ?? 0) + 1;
      const next: Totals = {
        hands: prev.hands + 1,
        noAction: prev.noAction + (hand.some(isAction) ? 0 : 1),
        withReaction: prev.withReaction + (hand.some((x) => has(x, "Reaction")) ? 1 : 0),
        masters: prev.masters + hand.filter((x) => has(x, "Master")).length,
        opened,
        caps: [...(prev.caps ?? []), start.map((v) => v.capacity ?? 0)].slice(-300),
      };
      try {
        localStorage.setItem(storeKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storeKey);
      if (saved) setTotals({ ...EMPTY, ...JSON.parse(saved) });
    } catch {}
    newGame();
    // Só ao abrir a aba.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId]);

  if (!cryptCards.length || !libCards.length) return <p className="faint">O deck precisa ter cripta e biblioteca para testar.</p>;
  if (!g) return null;

  // ---------- regras ----------
  const update = (fn: (s: Game) => Game) => setG((s) => (s ? fn(s) : s));
  const note = (s: Game, text: string): string[] => [`Turno ${s.turn} · ${PHASES[s.phase].name}: ${text}`, ...s.log].slice(0, 40);
  const handSize = (s: Game) => HAND + s.table.reduce((n, c) => n + fx.handSize(c), 0);
  const extraTransfers = (s: Game) => s.table.reduce((n, c) => n + fx.transfers(c), 0);
  /** O Shilmulo Tarot vale enquanto o vampiro que o carrega está pronto e há cartas nele. */
  const tarotOf = (s: Game) => {
    for (const v of s.ready) for (const c of v.gear) if (fx.drawsFromHeld(c) && c.held?.length) return { v, c };
    return null;
  };
  const drawLib = (s: Game, n: number): Game => {
    const got = s.library.slice(0, n);
    return got.length ? { ...s, hand: [...s.hand, ...got], library: s.library.slice(got.length), fresh: got[got.length - 1].key } : s;
  };
  /** Compra n cartas. Com o Tarot em jogo, a escolha fica para você. */
  const draw = (s: Game, n: number): Game => (n <= 0 ? s : tarotOf(s) ? { ...s, draws: s.draws + n } : drawLib(s, n));
  const refill = (s: Game): Game => draw(s, handSize(s) - s.hand.length - s.draws);
  const mapGear = (s: Game, key: number, fn: (c: Gear) => Gear): Game => {
    const inGear = (list: Gear[]) => list.map((c) => (c.key === key ? fn(c) : c));
    return { ...s, ready: s.ready.map((v) => ({ ...v, gear: inGear(v.gear) })), allies: s.allies.map((a) => ({ ...a, gear: inGear(a.gear) })) };
  };
  const findGear = (s: Game, key: number) => [...s.ready, ...s.allies].flatMap((m) => m.gear.map((c) => ({ owner: m, c }))).find((x) => x.c.key === key);

  /** Quem pode usar a carta agora. */
  const eligible = (s: Game, card: Lib): Target[] => {
    const k = kindOf(card);
    if (k === "masterOn") return s.ready.map((v) => `v${v.key}` as Target);
    const vamps = s.ready.filter((v) => !v.locked && (!card.clan || v.clan === card.clan)).map((v) => `v${v.key}` as Target);
    const allies = card.clan ? [] : s.allies.filter((a) => !a.locked).map((a) => `a${a.key}` as Target);
    if (k === "equip" || k === "action") return [...vamps, ...allies];
    return vamps;
  };
  const who = (s: Game, t: Target) => (t[0] === "v" ? s.ready.find((v) => `v${v.key}` === t) : s.allies.find((a) => `a${a.key}` === t));

  /** Joga a carta pelo servo escolhido. */
  const resolve = (s: Game, card: Lib, t: Target, from?: number): Game => {
    const actor = who(s, t);
    if (!actor) return s;
    const k = kindOf(card);
    const cost = card.poolCost ?? 0;
    let next: Game = {
      ...s,
      pick: null,
      pool: s.pool - cost,
      hand: s.hand.filter((x) => x.key !== card.key),
      allies: from == null ? s.allies : s.allies.map((a) => (a.key === from ? { ...a, held: (a.held ?? []).filter((x) => x.key !== card.key) } : a)),
    };
    const lockIt = k !== "masterOn";
    const add = (m: Vamp | Ally, extra: Partial<Gear> = {}) => ({ ...m, locked: lockIt ? true : m.locked, gear: k === "action" || k === "ally" ? m.gear : [...m.gear, { ...card, ...extra }] });
    const costTxt = cost ? ` (−${cost} pool)` : "";
    let text = "";
    if (k === "equip" || k === "retainer") {
      const held = fx.holdsTop(card) ? next.library.slice(0, fx.holdsTop(card)) : undefined;
      if (held) next = { ...next, library: next.library.slice(held.length) };
      text = `${actor.name} ${k === "equip" ? "equipou" : "contratou"} ${card.name}${costTxt} e virou.${held ? ` ${plural(held.length, "carta do topo foi", "cartas do topo foram")} para baixo dela.` : ""}`;
      next = t[0] === "v" ? { ...next, ready: next.ready.map((v) => (v.key === actor.key ? (add(v, { held }) as Vamp) : v)) } : { ...next, allies: next.allies.map((a) => (a.key === actor.key ? (add(a, { held }) as Ally) : a)) };
    } else if (k === "masterOn") {
      const take = fx.bloodToPool(card);
      next = { ...next, masters: isTrifle(card) ? next.masters : next.masters - 1, ready: next.ready.map((v) => (v.key === actor.key ? (add(v) as Vamp) : v)) };
      text = `pôs ${card.name} em ${actor.name}${costTxt}.`;
      if (take) {
        const v = next.ready.find((x) => x.key === actor.key)!;
        const n = Math.min(take, v.blood);
        next = { ...next, pool: next.pool + n, ready: next.ready.map((x) => (x.key === v.key ? { ...x, blood: x.blood - n } : x)) };
        text += ` ${n} de sangue foi para o pool.`;
      }
    } else if (k === "ally") {
      const stash = fx.stashesEquipment(card);
      next = { ...next, ready: next.ready.map((v) => (v.key === actor.key ? { ...v, locked: true } : v)), allies: [...next.allies, { ...card, gear: [], held: stash ? [] : undefined }], stash: stash ? { key: card.key, left: stash } : null };
      text = `${actor.name} recrutou ${card.name}${costTxt} e virou.${stash ? ` Escolha até ${stash} equipamentos para guardar nele.` : ""}`;
    } else {
      next = { ...next, ash: [card, ...next.ash] };
      next = t[0] === "v" ? { ...next, ready: next.ready.map((v) => (v.key === actor.key ? { ...v, locked: true } : v)) } : { ...next, allies: next.allies.map((a) => (a.key === actor.key ? { ...a, locked: true } : a)) };
      text = `${actor.name} agiu com ${card.name}${costTxt} e virou.`;
    }
    return refill({ ...next, log: note(s, text) });
  };

  const nextPhase = () =>
    update((s) => {
      if (s.pick || s.draws || s.trim) return { ...s, log: note(s, "resolva a escolha pendente antes de passar de fase.") };
      if (s.phase < 4) {
        const phase = s.phase + 1;
        const bonus = extraTransfers(s);
        return {
          ...s,
          phase,
          stash: null,
          transfers: phase === 3 ? transfersFor(seat, s.turn) + bonus : s.transfers,
          log: [`Turno ${s.turn} · fase de ${PHASES[phase].name}${phase === 3 && bonus ? ` (+${bonus} transferências de cartas na mesa)` : ""}`, ...s.log].slice(0, 40),
        };
      }
      const turn = s.turn + 1;
      const fresh = (list: Gear[]) => list.map((c) => ({ ...c, used: false }));
      const over = s.hand.length - handSize(s);
      return {
        ...s,
        turn,
        phase: 0,
        masters: 1,
        discardUsed: false,
        ready: s.ready.map((v) => ({ ...v, locked: false, gear: fresh(v.gear) })),
        allies: s.allies.map((a) => ({ ...a, locked: false, gear: fresh(a.gear) })),
        table: s.table.map((c) => ({ ...c, locked: false })),
        trim: over > 0 ? { to: "ash", n: over } : null,
        log: [`Turno ${turn} · seus servos desviram${over > 0 ? `; descarte ${over} para ficar com ${handSize(s)} na mão` : ""}`, ...s.log].slice(0, 40),
      };
    });

  // Tocar numa carta da mão: joga (conforme a fase) ou descarta na fase de descarte.
  const playCard = (card: Lib) =>
    update((s) => {
      const rest = s.hand.filter((x) => x.key !== card.key);
      const cost = card.poolCost ?? 0;
      if (s.draws) return { ...s, log: note(s, "primeiro escolha de onde comprar: biblioteca ou Shilmulo Tarot.") };
      if (s.trim) {
        const n = s.trim.n - 1;
        const moved = s.trim.to === "bottom" ? { library: [...s.library, card] } : { ash: [card, ...s.ash] };
        return { ...s, ...moved, hand: rest, trim: n > 0 ? { ...s.trim, n } : null, log: note(s, `${card.name} foi ${s.trim.to === "bottom" ? "para o fundo da biblioteca" : "descartada"}.`) };
      }
      if (s.stash) {
        if (!has(card, "Equipment")) return { ...s, log: note(s, "só equipamentos podem ser guardados aqui. Toque em Pronto para seguir.") };
        const left = s.stash.left - 1;
        const ally = s.allies.find((a) => a.key === s.stash!.key);
        return refill({ ...s, hand: rest, allies: s.allies.map((a) => (a.key === s.stash!.key ? { ...a, held: [...(a.held ?? []), card] } : a)), stash: left > 0 ? { ...s.stash, left } : null, log: note(s, `${card.name} foi guardada em ${ally?.name ?? "aliado"}.`) });
      }
      if (s.phase === 4) {
        if (s.discardUsed) return { ...s, log: note(s, "você já descartou neste turno.") };
        return refill({ ...s, hand: rest, ash: [card, ...s.ash], discardUsed: true, log: note(s, `descartou ${card.name} e comprou outra.`) });
      }
      if (cost > s.pool) return { ...s, log: note(s, `pool insuficiente para ${card.name}.`) };
      const k = kindOf(card);
      const inPlay = [...s.table, ...s.allies, ...[...s.ready, ...s.allies].flatMap((m) => m.gear)];
      if (k !== "master" && k !== "action" && k !== "other" && isUnique(card) && inPlay.some((x) => x.name === card.name))
        return { ...s, log: note(s, `${card.name} é única e você já tem uma em jogo.`) };
      if (has(card, "Master")) {
        const oot = isOutOfTurn(card);
        if (!oot && s.phase !== 1) return { ...s, log: note(s, `${card.name} é master: só na fase de master.`) };
        if (!oot && s.masters < 1 && !isTrifle(card)) return { ...s, log: note(s, "você já usou as ações de master deste turno.") };
        if (k === "masterOn") {
          const targets = eligible(s, card);
          if (!targets.length) return { ...s, log: note(s, `${card.name} vai num vampiro em jogo, e você ainda não tem nenhum.`) };
          return targets.length === 1 ? resolve(s, card, targets[0]) : { ...s, pick: { card }, log: note(s, `escolha o vampiro que recebe ${card.name}.`) };
        }
        const spent = oot || isTrifle(card) ? s.masters : s.masters - 1;
        let next: Game = { ...s, hand: rest, pool: s.pool - cost, masters: spent };
        let text = `jogou ${card.name}${cost ? ` (−${cost} pool)` : ""}${isTrifle(card) ? " (trifle: ganhou mais uma ação de master)" : ""}${oot ? " (fora de turno)" : ""}.`;
        if (k === "perm") {
          next = { ...next, table: [...next.table, { ...card }] };
          text = `pôs ${card.name} na mesa${cost ? ` (−${cost} pool)` : ""}.`;
        } else {
          next = { ...next, ash: [card, ...next.ash] };
          if (fx.cryptToUncontrolled(card) && next.crypt.length) {
            next = { ...next, crypt: next.crypt.slice(1), uncontrolled: [...next.uncontrolled, toVamp(next.crypt[0])] };
            text += ` ${s.crypt[0].name} veio da cripta.`;
          }
          if (fx.tribute(card)) {
            const n = next.ready.filter((v) => v.blood > 0).length;
            next = { ...next, pool: next.pool + n, ready: next.ready.map((v) => (v.blood > 0 ? { ...v, blood: v.blood - 1 } : v)) };
            text += ` +${n} pool.`;
          }
        }
        return refill({ ...next, log: note(s, text) });
      }
      if (k === "perm") return refill({ ...s, hand: rest, pool: s.pool - cost, table: [...s.table, { ...card }], log: note(s, `pôs ${card.name} na mesa.`) });
      if (k !== "other") {
        if (s.phase !== 2) return { ...s, log: note(s, `${card.name} é usada na fase de servos.`) };
        const targets = eligible(s, card);
        if (!targets.length) return { ...s, log: note(s, card.clan ? `${card.name} pede um vampiro ${card.clan} desvirado.` : "nenhum servo desvirado para agir.") };
        return targets.length === 1 ? resolve(s, card, targets[0]) : { ...s, pick: { card }, log: note(s, `escolha quem usa ${card.name}.`) };
      }
      // Reações, combates e modificadores: jogadas durante ações (suas ou dos outros).
      return refill({ ...s, hand: rest, ash: [card, ...s.ash], pool: s.pool - cost, log: note(s, `jogou ${card.name} (${typeLabel(card.types).toLowerCase()}) e repôs.`) });
    });

  const choose = (t: Target) => update((s) => (s.pick ? resolve(s, s.pick.card, t, s.pick.from) : s));
  /** Equipar com uma carta guardada no aliado (Aaron Fletcher): ação de +1 stealth de qualquer servo seu. */
  const equipFromAlly = (allyKey: number, card: Lib) =>
    update((s) => {
      if (s.phase !== 2) return { ...s, log: note(s, "equipar é uma ação: use na fase de servos.") };
      if ((card.poolCost ?? 0) > s.pool) return { ...s, log: note(s, `pool insuficiente para ${card.name}.`) };
      const targets = eligible(s, card);
      if (!targets.length) return { ...s, log: note(s, "nenhum servo desvirado para equipar.") };
      return targets.length === 1 ? resolve(s, card, targets[0], allyKey) : { ...s, pick: { card, from: allyKey }, log: note(s, `escolha quem equipa ${card.name}.`) };
    });
  const stashFromAsh = (card: Lib) =>
    update((s) => {
      if (!s.stash) return s;
      const left = s.stash.left - 1;
      return { ...s, ash: s.ash.filter((x) => x.key !== card.key), allies: s.allies.map((a) => (a.key === s.stash!.key ? { ...a, held: [...(a.held ?? []), card] } : a)), stash: left > 0 ? { ...s.stash, left } : null, log: note(s, `${card.name} saiu das cinzas e foi guardada.`) };
    });

  const vampAct = (key: number, kind: "caçar" | "bleed" | "anarch") =>
    update((s) => {
      const v = s.ready.find((x) => x.key === key);
      if (!v || v.locked || s.phase !== 2) return s;
      if (kind === "anarch") {
        const cost = anarchCost(s.ready.some((x) => x.key !== key && x.anarch));
        if (v.blood < cost) return { ...s, log: note(s, `${v.name} precisa de ${cost} de sangue para virar anarch.`) };
        return { ...s, ready: s.ready.map((x) => (x.key === key ? { ...x, locked: true, anarch: true, blood: x.blood - cost } : x)), log: note(s, `${v.name} virou anarch (−${cost} sangue, ação de +1 stealth).`) };
      }
      return {
        ...s,
        ready: s.ready.map((x) => (x.key === key ? { ...x, locked: true, blood: kind === "caçar" ? Math.min(x.capacity ?? 99, x.blood + 1) : x.blood } : x)),
        log: note(s, kind === "caçar" ? `${v.name} caçou (+1 sangue) e virou.` : `${v.name} fez bleed na presa e virou.`),
      };
    });
  const allyBleed = (key: number) =>
    update((s) => {
      const a = s.allies.find((x) => x.key === key);
      if (!a || a.locked || s.phase !== 2) return s;
      return { ...s, allies: s.allies.map((x) => (x.key === key ? { ...x, locked: true } : x)), log: note(s, `${a.name} fez bleed na presa e virou.`) };
    });

  const transfer = (key: number) =>
    update((s) => {
      if (s.phase !== 3 || s.transfers < 1 || s.pool < 2) return s;
      const v = s.uncontrolled.find((x) => x.key === key);
      if (!v) return s;
      return { ...s, transfers: s.transfers - 1, pool: s.pool - 1, uncontrolled: s.uncontrolled.map((x) => (x.key === key ? { ...x, blood: x.blood + 1 } : x)), log: note(s, `+1 sangue em ${v.name}.`) };
    });
  const bringIn = (key: number) =>
    update((s) => {
      const v = s.uncontrolled.find((x) => x.key === key);
      if (!v || s.phase !== 3 || v.capacity == null || v.blood < v.capacity) return s;
      return { ...s, uncontrolled: s.uncontrolled.filter((x) => x.key !== key), ready: [...s.ready, { ...v, locked: false }], log: note(s, `${v.name} entrou em jogo.`) };
    });
  /** Mesclar: o vampiro da região não controlada vai para cima (ou para baixo) do que já está em jogo. O sangue dele é queimado. */
  const merge = (key: number) =>
    update((s) => {
      const u = s.uncontrolled.find((x) => x.key === key);
      const v = u && s.ready.find((x) => !x.under?.length && canMerge(x, u));
      if (!u || !v || s.phase !== 3 || s.transfers < 4 || s.pool < 2) return s;
      const adv = isAdvancedCard(u) ? u : v;
      const base = adv === u ? v : u;
      const merged: Vamp = { ...v, key: adv.key, name: adv.name, adv: adv.adv, group: adv.group, img: adv.img, capacity: adv.capacity, disciplines: adv.disciplines, text: adv.text, clan: adv.clan, under: [base], anarch: v.anarch || isAnarch(adv) };
      return {
        ...s,
        transfers: s.transfers - 4,
        pool: s.pool - 1,
        uncontrolled: s.uncontrolled.filter((x) => x.key !== key),
        ready: s.ready.map((x) => (x.key === v.key ? merged : x)),
        log: note(s, `${adv.name} mesclou com a versão base (4 transferências e 1 de pool).${u.blood ? ` O sangue que estava em ${u.name} foi queimado.` : ""}`),
      };
    });
  const fromCrypt = (effect = false) =>
    update((s) => {
      if (!s.crypt.length) return s;
      if (!effect && (s.phase !== 3 || s.transfers < 4 || s.pool < 2)) return s;
      const v = s.crypt[0];
      return {
        ...s,
        transfers: effect ? s.transfers : s.transfers - 4,
        pool: effect ? s.pool : s.pool - 1,
        crypt: s.crypt.slice(1),
        uncontrolled: [...s.uncontrolled, toVamp(v)],
        log: note(s, effect ? `${v.name} veio da cripta por efeito de carta.` : `trouxe ${v.name} da cripta (4 transferências e 1 de pool).`),
      };
    });
  const extraDraw = () => update((s) => ({ ...draw(s, 1), log: note(s, "comprou 1 carta por efeito.") }));
  const drawFromLibrary = () => update((s) => (s.draws ? { ...drawLib(s, 1), draws: s.draws - 1 } : s));
  const drawFromTarot = (gearKey: number, card: Lib) =>
    update((s) => {
      if (!s.draws) return s;
      const next = mapGear(s, gearKey, (c) => ({ ...c, held: (c.held ?? []).filter((x) => x.key !== card.key) }));
      const after = { ...next, hand: [...next.hand, card], fresh: card.key, draws: next.draws - 1, log: note(s, `comprou ${card.name} do Shilmulo Tarot.`) };
      // Se o Tarot esvaziou, o resto vem da biblioteca.
      return tarotOf(after) ? after : { ...drawLib(after, after.draws), draws: 0 };
    });

  // ---------- efeitos de cartas em jogo ----------
  const heart = (gearKey: number, n: number) =>
    update((s) => {
      const f = findGear(s, gearKey);
      if (!f || f.c.used || s.phase !== 0 || f.owner.locked) return s;
      const next = drawLib(mapGear(s, gearKey, (c) => ({ ...c, used: true })), n);
      const got = next.hand.length - s.hand.length;
      return { ...next, trim: got ? { to: "bottom", n: got } : null, log: note(s, `${f.c.name}: comprou ${got} sem descartar. Agora escolha ${got} da mão para o fundo da biblioteca.`) };
    });
  const feedTarot = (gearKey: number) =>
    update((s) => {
      const f = findGear(s, gearKey);
      if (!f || f.c.used || s.phase !== 0 || !s.library.length) return s;
      return { ...mapGear(s, gearKey, (c) => ({ ...c, used: true, held: [...(c.held ?? []), s.library[0]] })), library: s.library.slice(1), log: note(s, `a carta do topo foi para ${f.c.name}.`) };
    });
  const bloodPool = (gearKey: number, dir: "pool" | "sangue") =>
    update((s) => {
      const f = findGear(s, gearKey);
      const v = f && s.ready.find((x) => x.key === f.owner.key);
      if (!f || !v || f.c.used || s.phase !== fx.bloodPoolPhase(f.c)) return s;
      if (dir === "pool" && v.blood < 1) return { ...s, log: note(s, `${v.name} não tem sangue para mover.`) };
      if (dir === "sangue" && (s.pool < 2 || (v.capacity != null && v.blood >= v.capacity))) return { ...s, log: note(s, `não dá para pôr mais sangue em ${v.name}.`) };
      const d = dir === "pool" ? -1 : 1;
      const next = mapGear(s, gearKey, (c) => ({ ...c, used: true }));
      return { ...next, pool: s.pool - d, ready: next.ready.map((x) => (x.key === v.key ? { ...x, blood: x.blood + d } : x)), log: note(s, `${f.c.name}: ${dir === "pool" ? `1 sangue de ${v.name} foi para o pool` : `1 de pool foi para ${v.name}`}.`) };
    });
  const lockPerm = (key: number) =>
    update((s) => {
      const c = s.table.find((x) => x.key === key);
      if (!c || c.locked) return s;
      let next: Game = { ...s, table: s.table.map((x) => (x.key === key ? { ...x, locked: true } : x)) };
      let text = `virou ${c.name}.`;
      if (fx.extraMaster(c)) {
        if (s.phase !== 1) return { ...s, log: note(s, `${c.name} vira na fase de master.`) };
        next = { ...next, masters: next.masters + 1 };
        text = `virou ${c.name}: +1 ação de master neste turno.`;
      }
      const n = fx.lockDraw(c);
      if (n) {
        next = drawLib(next, n);
        const over = next.hand.length - handSize(next);
        if (over > 0) next = { ...next, trim: { to: "ash", n: over } };
        text = `virou ${c.name} e comprou ${n}${over > 0 ? `; descarte ${over}` : ""}.`;
      }
      return { ...next, log: note(s, text) };
    });
  const burn = (key: number) =>
    update((s) => {
      const perm = s.table.find((x) => x.key === key);
      if (perm) return { ...s, table: s.table.filter((x) => x.key !== key), ash: [perm, ...s.ash], log: note(s, `${perm.name} foi para as cinzas.`) };
      const f = findGear(s, key);
      if (!f) return s;
      const strip = (list: Gear[]) => list.filter((c) => c.key !== key);
      // Cartas guardadas embaixo dela também queimam.
      return { ...s, ready: s.ready.map((v) => ({ ...v, gear: strip(v.gear) })), allies: s.allies.map((a) => ({ ...a, gear: strip(a.gear) })), ash: [f.c, ...(f.c.held ?? []), ...s.ash], log: note(s, `${f.c.name} foi para as cinzas.`) };
    });

  // ---------- tela ----------
  const t = totals;
  const turnsNow = influenceTurns(g.startCaps, seat);
  const avgTurn = (k: number) => {
    const list = (t.caps ?? []).map((cs) => influenceTurns(cs, seat)[k]).filter((x): x is number => x != null);
    return list.length ? (list.reduce((a, b) => a + b, 0) / list.length).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "–";
  };
  const tip =
    t.hands < 5
      ? "Jogue algumas partidas para ver as tendências do deck."
      : t.noAction / t.hands >= 0.25
        ? "Muitas mãos começam sem nenhuma ação. Vale trocar um master ou uma reação por mais uma ação barata."
        : t.masters / t.hands >= 2.5
          ? "A mão inicial costuma vir com muitos masters. Eles travam a mão porque só dá para jogar um por turno."
          : t.withReaction / t.hands < 0.5
            ? "Em metade das mãos você não tem reação para se defender. Se o deck depende de bloquear, coloque mais reações."
            : "As mãos testadas estão equilibradas: ações para jogar e reações para se defender.";
  const ph = g.phase;
  const picks = g.pick ? new Set(eligible(g, g.pick.card)) : new Set<Target>();
  const tarot = tarotOf(g);
  const otherAnarch = (key: number) => g.ready.some((x) => x.key !== key && x.anarch);

  /** Uma carta embaixo de outra, como na cascata da paciência: só a faixa de cima (com o nome) aparece. Toque para abrir. */
  const strip = (c: { key: number; name: string; img: string }, opts: { crypt?: boolean; label?: string; id?: string } = {}, children?: ReactNode) => (
    <div key={opts.id ?? c.key} className={`ht-strip ${open === c.key ? "open" : ""}`}>
      <button type="button" className="ht-strip-face" onClick={() => setOpen(open === c.key ? null : c.key)} title={c.name} aria-expanded={open === c.key}>
        <CardArt name={c.name} src={c.img} crypt={opts.crypt} />
        <span>{opts.label ? `${opts.label} · ` : ""}{c.name}</span>
      </button>
      {children}
    </div>
  );

  const gearStrip = (c: Gear, owner: Vamp | Ally, isVamp: boolean) => {
    const heartN = fx.drawThenBottom(c);
    const bpPhase = fx.bloodPoolPhase(c);
    return strip(
      c,
      {},
      <>
        <span className="ht-vbtns">
          {isVamp && heartN > 0 && ph === 0 && !c.used && !owner.locked && !g.trim && (
            <>
              {[1, 2, 3].slice(0, heartN).map((n) => (
                <button key={n} type="button" onClick={() => heart(c.key, n)}>+{n}</button>
              ))}
            </>
          )}
          {isVamp && fx.feedsOnUnlock(c) && ph === 0 && !c.used && g.library.length > 0 && (
            <button type="button" onClick={() => feedTarot(c.key)}>Topo → aqui</button>
          )}
          {isVamp && bpPhase === ph && !c.used && (
            <>
              <button type="button" onClick={() => bloodPool(c.key, "pool")} title="Mover 1 sangue do vampiro para o pool">→ pool</button>
              <button type="button" onClick={() => bloodPool(c.key, "sangue")} title="Mover 1 de pool para o vampiro">+1 sangue</button>
            </>
          )}
          <button type="button" className="ht-x" onClick={() => burn(c.key)} title={`Queimar ${c.name}`} aria-label={`Queimar ${c.name}`}>×</button>
        </span>
        {c.held && (
          <div className="ht-held">
            <small>{plural(c.held.length, "carta guardada", "cartas guardadas")}</small>
            {(open === c.key || (g.draws > 0 && tarot?.c.key === c.key)) &&
              c.held.map((h) => (
                <button key={h.key} type="button" className="ht-chip" disabled={!(g.draws > 0 && tarot?.c.key === c.key)} onClick={() => drawFromTarot(c.key, h)} title={g.draws ? `Comprar ${h.name}` : h.name}>
                  {h.name}
                </button>
              ))}
          </div>
        )}
      </>,
    );
  };

  return (
    <div className="ht">
      <div className="ht-table">
        <div className="ht-status">
          <div className="ht-turn">
            <b>Turno {g.turn}</b>
            <div className="ht-phases">
              {PHASES.map((p, i) => (
                <span key={p.name} className={i === ph ? "on" : i < ph ? "past" : undefined}>{p.name}</span>
              ))}
            </div>
          </div>
          <div className="ht-counters">
            <span title="Pool"><small>pool</small><b>{g.pool}</b></span>
            {ph === 1 && <span title="Ações de master"><small>masters</small><b>{g.masters}</b></span>}
            {ph === 3 && <span title="Transferências"><small>transf.</small><b>{g.transfers}</b></span>}
            <span title="Cripta"><small>cripta</small><b>{g.crypt.length}</b></span>
            <span title="Biblioteca"><small>bibl.</small><b>{g.library.length}</b></span>
            <span title="Cinzas"><small>cinzas</small><b>{g.ash.length}</b></span>
          </div>
        </div>
        <p className="ht-tip-line">{PHASES[ph].tip}</p>

        {g.pick && (
          <div className="ht-ask">
            <span>Escolha quem {kindOf(g.pick.card) === "masterOn" ? "recebe" : "usa"} <b>{g.pick.card.name}</b>.</span>
            <button type="button" className="secondary" onClick={() => update((s) => ({ ...s, pick: null }))}>Cancelar</button>
          </div>
        )}
        {g.draws > 0 && (
          <div className="ht-ask">
            <span>{plural(g.draws, "compra", "compras")}: toque numa carta do Shilmulo Tarot ou compre da biblioteca.</span>
            <button type="button" onClick={drawFromLibrary} disabled={!g.library.length}>Comprar da biblioteca</button>
          </div>
        )}
        {g.trim && (
          <div className="ht-ask">
            <span>Toque em {plural(g.trim.n, "carta", "cartas")} da mão para {g.trim.to === "bottom" ? "pôr no fundo da biblioteca" : "descartar"}.</span>
          </div>
        )}
        {g.stash && (
          <div className="ht-ask">
            <span>Toque em até {plural(g.stash.left, "equipamento", "equipamentos")} da mão{g.ash.some((c) => has(c, "Equipment")) ? " ou das cinzas" : ""} para guardar no aliado.</span>
            {g.ash.filter((c) => has(c, "Equipment")).slice(0, 6).map((c) => (
              <button key={c.key} type="button" className="ht-chip" onClick={() => stashFromAsh(c)}>{c.name}</button>
            ))}
            <button type="button" className="secondary" onClick={() => update((s) => ({ ...s, stash: null }))}>Pronto</button>
          </div>
        )}

        <p className="ht-zone">Em jogo · {plural(g.ready.length, "vampiro", "vampiros")}{g.allies.length ? ` e ${plural(g.allies.length, "aliado", "aliados")}` : ""}</p>
        <div className="ht-row">
          {g.ready.length === 0 && <p className="ht-empty">Nenhum vampiro em jogo ainda. Traga um na fase de influência.</p>}
          {g.ready.map((v) => {
            const target = `v${v.key}` as Target;
            const cost = anarchCost(otherAnarch(v.key));
            return (
              <div key={v.key} className={`ht-stack ${picks.has(target) ? "pickable" : ""}`}>
                <div className={`ht-card ${v.locked ? "locked" : ""}`}>
                  <CardArt name={v.name} src={v.img} crypt />
                  <span className="ht-cap" title="Sangue">{v.blood}</span>
                  {v.anarch && <span className="ht-badge">Anarch</span>}
                  <small>{v.name}{v.adv && !isAdvanced(v.name) ? " (ADV)" : ""}</small>
                  {picks.has(target) ? (
                    <span className="ht-vbtns"><button type="button" className="go" onClick={() => choose(target)}>Escolher</button></span>
                  ) : (
                    ph === 2 && !v.locked && !g.pick && (
                      <span className="ht-vbtns">
                        <button type="button" onClick={() => vampAct(v.key, "bleed")}>Bleed</button>
                        <button type="button" onClick={() => vampAct(v.key, "caçar")}>Caçar</button>
                        {!v.anarch && !isTitled(v) && (
                          <button type="button" onClick={() => vampAct(v.key, "anarch")} disabled={v.blood < cost} title={`Ação de +1 stealth. Custa ${cost} de sangue.`}>Virar anarch ({cost})</button>
                        )}
                      </span>
                    )
                  )}
                  {v.locked && <em>virado</em>}
                </div>
                {(v.under?.length || v.gear.length) ? (
                  <div className="ht-gear">
                    {v.under?.map((u) => strip(u, { crypt: true, label: "mesclado", id: `u${u.key}` }))}
                    {v.gear.map((c) => gearStrip(c, v, true))}
                  </div>
                ) : null}
              </div>
            );
          })}
          {g.allies.map((a) => {
            const target = `a${a.key}` as Target;
            return (
              <div key={a.key} className={`ht-stack ally ${picks.has(target) ? "pickable" : ""}`}>
                <div className={`ht-card ${a.locked ? "locked" : ""}`}>
                  <CardArt name={a.name} src={a.img} />
                  <span className="ht-badge">Aliado</span>
                  <small>{a.name}</small>
                  {picks.has(target) ? (
                    <span className="ht-vbtns"><button type="button" className="go" onClick={() => choose(target)}>Escolher</button></span>
                  ) : (
                    ph === 2 && !a.locked && !g.pick && (
                      <span className="ht-vbtns"><button type="button" onClick={() => allyBleed(a.key)}>Bleed</button></span>
                    )
                  )}
                  {a.locked && <em>virado</em>}
                </div>
                {(a.held?.length || a.gear.length) ? (
                  <div className="ht-gear">
                    {a.held?.map((h) =>
                      strip(
                        h,
                        { label: "guardado", id: `h${h.key}` },
                        ph === 2 && !g.pick ? (
                          <span className="ht-vbtns"><button type="button" onClick={() => equipFromAlly(a.key, h)}>Equipar</button></span>
                        ) : null,
                      ),
                    )}
                    {a.gear.map((c) => gearStrip(c, a, false))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {g.table.length > 0 && (
          <>
            <p className="ht-zone">Na mesa · {g.table.length}</p>
            <div className="ht-row">
              {g.table.map((c) => {
                const usable = fx.extraMaster(c) ? ph === 1 : fx.lockDraw(c) > 0 || fx.locks(c);
                return (
                  <div key={c.key} className={`ht-card ${c.locked ? "locked" : ""}`}>
                    <CardArt name={c.name} src={c.img} />
                    <small>{c.name}</small>
                    <span className="ht-vbtns">
                      {usable && !c.locked && (
                        <button type="button" onClick={() => lockPerm(c.key)} title={fx.extraMaster(c) ? "+1 ação de master" : fx.lockDraw(c) ? `Comprar ${fx.lockDraw(c)}` : "Virar"}>
                          {fx.extraMaster(c) ? "Virar: +1 master" : fx.lockDraw(c) ? `Virar: +${fx.lockDraw(c)} cartas` : "Virar"}
                        </button>
                      )}
                      <button type="button" className="ht-x" onClick={() => burn(c.key)} title={`Queimar ${c.name}`} aria-label={`Queimar ${c.name}`}>×</button>
                    </span>
                    {c.locked && <em>virado</em>}
                  </div>
                );
              })}
            </div>
          </>
        )}

        <p className="ht-zone">
          Região não controlada · {g.uncontrolled.length}
          {g.crypt.length > 0 && (
            <button
              type="button"
              className="ht-mini"
              onClick={() => fromCrypt()}
              disabled={ph !== 3 || g.transfers < 4 || g.pool < 2}
              title={ph !== 3 ? "Só na fase de influência" : g.transfers < 4 ? "Precisa de 4 transferências" : undefined}
            >
              + Comprar da cripta (4 transf. + 1 pool)
            </button>
          )}
        </p>
        <div className="ht-row">
          {g.uncontrolled.map((v) => {
            const mergeWith = g.ready.find((x) => !x.under?.length && canMerge(x, v));
            return (
              <div key={v.key} className="ht-card">
                <CardArt name={v.name} src={v.img} crypt />
                <span className="ht-cap" title="Sangue / capacidade">{v.blood}/{v.capacity ?? "?"}</span>
                <small>{v.name}{v.adv && !isAdvanced(v.name) ? " (ADV)" : ""}</small>
                {ph === 3 && (
                  <span className="ht-vbtns">
                    {mergeWith && (
                      <button type="button" className="go" onClick={() => merge(v.key)} disabled={g.transfers < 4 || g.pool < 2} title={`Mesclar com ${mergeWith.name}: 4 transferências e 1 de pool`}>Mesclar</button>
                    )}
                    {v.capacity != null && v.blood >= v.capacity ? (
                      <button type="button" className="go" onClick={() => bringIn(v.key)}>Pôr em jogo</button>
                    ) : (
                      <button type="button" onClick={() => transfer(v.key)} disabled={g.transfers < 1 || g.pool < 2}>+1 sangue</button>
                    )}
                  </span>
                )}
                {ph !== 3 && mergeWith && <em>pode mesclar</em>}
              </div>
            );
          })}
        </div>

        <p className="ht-zone">
          Mão · {g.hand.length} cartas{handSize(g) !== HAND ? ` (limite ${handSize(g)})` : ""}
          <span> · {g.trim ? "toque para escolher" : ph === 4 ? "toque para descartar e comprar outra" : "toque numa carta para jogar e repor"}</span>
        </p>
        <div className="ht-row">
          {g.hand.map((c) => (
            <button key={c.key} type="button" className={`ht-card ${c.key === g.fresh ? "new" : ""} ${g.pick?.card.key === c.key ? "picking" : ""}`} onClick={() => playCard(c)} title={ph === 4 ? `Descartar ${c.name}` : `Jogar ${c.name}`}>
              <CardArt name={c.name} src={c.img} />
              <small>{c.name}</small>
              <em>
                {c.types.flatMap(typeKeys).map((k) => (
                  <VtesIcon key={k} src={typeIcon(k)} back="circle" />
                ))}
                {typeLabel(c.types)}{c.poolCost ? ` · ${c.poolCost} pool` : ""}{c.clan ? ` · ${c.clan}` : ""}</em>
            </button>
          ))}
        </div>

        <div className="ht-ctrl">
          <button type="button" onClick={nextPhase}>{ph < 4 ? `Próxima fase: ${PHASES[ph + 1].name} →` : `Encerrar turno ${g.turn} →`}</button>
          <button type="button" className="secondary" onClick={extraDraw} disabled={!g.library.length}>Comprar 1 carta</button>
          <button type="button" className="secondary" onClick={() => fromCrypt(true)} disabled={!g.crypt.length} title="Para cartas que trazem vampiro da cripta sem gastar transferências">Cripta → região (efeito)</button>
          <button type="button" className="secondary" onClick={() => newGame()}>↻ Nova partida</button>
        </div>
        <ol className="ht-log">
          {g.log.slice(0, 6).map((l, i) => <li key={`${i}-${l}`}>{l}</li>)}
        </ol>
      </div>

      <div className="ht-side">
        <section className="panel">
          <h3>Esta partida</h3>
          <div className="ht-seat" role="group" aria-label="Seu lugar na mesa">
            <span>Seu lugar na mesa</span>
            <div>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={n === seat ? "on" : undefined}
                  onClick={() => {
                    setSeat(n);
                    newGame(n);
                  }}
                  aria-pressed={n === seat}
                >
                  {n}º
                </button>
              ))}
            </div>
          </div>
          <dl className="ht-kv">
            <div><dt>1º vampiro em jogo (previsão)</dt><dd>{turnsNow[0] ? `turno ${turnsNow[0]}` : "–"}</dd></div>
            <div><dt>2º vampiro em jogo (previsão)</dt><dd>{turnsNow[1] ? `turno ${turnsNow[1]}` : "–"}</dd></div>
            <div><dt>Ações na mão</dt><dd>{g.hand.filter(isAction).length}</dd></div>
            <div><dt>Masters na mão</dt><dd>{g.hand.filter((c) => has(c, "Master")).length}</dd></div>
            <div><dt>Reações na mão</dt><dd>{g.hand.filter((c) => has(c, "Reaction")).length}</dd></div>
          </dl>
        </section>
        <section className="panel">
          <h3>Em {t.hands} {t.hands === 1 ? "mão inicial testada" : "mãos iniciais testadas"}</h3>
          <dl className="ht-kv">
            {mainDisc.map((d) => (
              <div key={d}><dt>
                Abriu com <VtesIcon src={discIcon(d).src} back="circle" /> {d.toUpperCase()}
              </dt><dd>{pct(t.opened[d] ?? 0, t.hands)}</dd></div>
            ))}
            <div><dt>1º vampiro, em média</dt><dd>turno {avgTurn(0)}</dd></div>
            <div><dt>2º vampiro, em média</dt><dd>turno {avgTurn(1)}</dd></div>
            <div><dt>Teve ao menos 1 reação</dt><dd>{pct(t.withReaction, t.hands)}</dd></div>
            <div><dt>Mão sem nenhuma ação</dt><dd>{pct(t.noAction, t.hands)}</dd></div>
            <div><dt>Masters por mão</dt><dd>{t.hands ? (t.masters / t.hands).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "–"}</dd></div>
          </dl>
          {t.hands > 1 && (
            <button
              type="button"
              className="ht-reset"
              onClick={() => {
                setTotals(EMPTY);
                try {
                  localStorage.removeItem(storeKey);
                } catch {}
              }}
            >
              Zerar contagem
            </button>
          )}
        </section>
        <section className="panel ht-help">
          <h3>Cartas com regra própria</h3>
          <p>O simulador lê o texto das cartas. Equipamentos, lacaios e masters como Blood Doll ficam embaixo do vampiro, em cascata. Toque na faixa para ver a carta.</p>
          <ul>
            <li><b>Heart of Nizchetus</b>: na fase de desvirar, compra até 3 e devolve o mesmo número ao fundo.</li>
            <li><b>Shilmulo Tarot</b>: guarda cartas do topo; ao comprar, você escolhe entre ela e a biblioteca.</li>
            <li><b>The Parthenon</b>: vire na fase de master para jogar mais um master.</li>
            <li><b>Blood Doll e Vessel</b>: movem 1 sangue entre o vampiro e o pool.</li>
            <li><b>Aaron Fletcher</b>: guarda até 3 equipamentos para seus servos equiparem depois.</li>
            <li>Também: Information Highway, Fragment of the Book of Nod, Effective Management, Tribute to the Master, Villein, trifles e masters fora de turno.</li>
          </ul>
        </section>
        <p className="ht-tip">{tip}</p>
      </div>
    </div>
  );
}
