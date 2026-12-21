"use client";

import { useEffect, useMemo, useState } from "react";
import { CardArt } from "@/components/CardArt";
import { VtesIcon } from "@/components/VtesIcon";
import { discIcon, typeIcon, typeKeys } from "@/lib/vtesIcons";

export type TestCrypt = { id: number; name: string; count: number; capacity: number | null; disciplines: string[]; img: string };
export type TestLib = { id: number; name: string; count: number; types: string[]; img: string; poolCost?: number };

type Card<T> = T & { key: number };
type Vamp = Card<TestCrypt> & { blood: number; locked?: boolean };
type Totals = { hands: number; noAction: number; withReaction: number; masters: number; opened: Record<string, number>; caps?: number[][] };

const PHASES = [
  { name: "Desvirar", tip: "Seus vampiros em jogo desviram e ficam prontos." },
  { name: "Master", tip: "Jogue até 1 carta master: toque nela na mão." },
  { name: "Servos", tip: "Cada vampiro desvirado pode agir. Toque numa carta de ação, ou use Bleed e Caçar no vampiro." },
  { name: "Influência", tip: "Use as transferências: +1 de sangue custa 1 transferência e 1 de pool. Trazer da cripta custa 4 transferências e 1 de pool." },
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

function expand<T extends { count: number }>(list: T[]): Card<T>[] {
  let key = 0;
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

type Game = {
  turn: number;
  phase: number;
  pool: number;
  transfers: number;
  masterUsed: boolean;
  discardUsed: boolean;
  crypt: Card<TestCrypt>[];
  uncontrolled: Vamp[];
  ready: Vamp[];
  library: Card<TestLib>[];
  hand: Card<TestLib>[];
  ash: Card<TestLib>[];
  fresh: number | null;
  log: string[];
  /** Capacidade dos 4 vampiros do começo, para a previsão. */
  startCaps: number[];
};

/** Simulador de partida solo: começa com 4 vampiros e 7 cartas e vai rodando os turnos com as 5 fases. */
export function HandTester({ deckId, crypt, library }: { deckId: number; crypt: TestCrypt[]; library: TestLib[] }) {
  const cryptCards = useMemo(() => expand(crypt), [crypt]);
  const libCards = useMemo(() => expand(library), [library]);
  const storeKey = `pb-mao-${deckId}`;
  const [seat, setSeat] = useState(3);
  const [totals, setTotals] = useState<Totals>(EMPTY);
  const [g, setG] = useState<Game | null>(null);

  const mainDisc = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of crypt) for (const d of new Set(c.disciplines.map((x) => x.toLowerCase()))) n.set(d, (n.get(d) ?? 0) + c.count);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d]) => d);
  }, [crypt]);

  const newGame = (seatNow = seat) => {
    const cr = shuffle(cryptCards);
    const lib = shuffle(libCards);
    const start = cr.slice(0, 4);
    const hand = lib.slice(0, 7);
    setG({
      turn: 1,
      phase: 0,
      pool: START_POOL,
      transfers: transfersFor(seatNow, 1),
      masterUsed: false,
      discardUsed: false,
      crypt: cr.slice(4),
      uncontrolled: start.map((c) => ({ ...c, blood: 0 })),
      ready: [],
      library: lib.slice(7),
      hand,
      ash: [],
      fresh: null,
      startCaps: start.map((v) => v.capacity ?? 0),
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

  const update = (fn: (s: Game) => Game) => setG((s) => (s ? fn(s) : s));
  const note = (s: Game, text: string): string[] => [`Turno ${s.turn} · ${PHASES[s.phase].name}: ${text}`, ...s.log].slice(0, 40);
  const drawOne = (s: Game): Game => (s.library.length ? { ...s, hand: [...s.hand, s.library[0]], library: s.library.slice(1), fresh: s.library[0].key } : s);

  const nextPhase = () =>
    update((s) => {
      if (s.phase < 4) {
        const phase = s.phase + 1;
        return { ...s, phase, log: [`Turno ${s.turn} · fase de ${PHASES[phase].name}`, ...s.log].slice(0, 40) };
      }
      const turn = s.turn + 1;
      return {
        ...s,
        turn,
        phase: 0,
        transfers: transfersFor(seat, turn),
        masterUsed: false,
        discardUsed: false,
        ready: s.ready.map((v) => ({ ...v, locked: false })),
        log: [`Turno ${turn} · seus vampiros desviram`, ...s.log].slice(0, 40),
      };
    });

  // Tocar numa carta da mão: joga (conforme a fase) ou descarta na fase de descarte. Sempre repõe.
  const playCard = (card: Card<TestLib>) =>
    update((s) => {
      const rest = s.hand.filter((x) => x.key !== card.key);
      const cost = card.poolCost ?? 0;
      if (s.phase === 4) {
        if (s.discardUsed) return { ...s, log: note(s, "você já descartou neste turno.") };
        return drawOne({ ...s, hand: rest, ash: [card, ...s.ash], discardUsed: true, log: note(s, `descartou ${card.name} e comprou outra.`) });
      }
      if (has(card, "Master")) {
        if (s.phase !== 1) return { ...s, log: note(s, `${card.name} é master: só na fase de master.`) };
        if (s.masterUsed) return { ...s, log: note(s, "você já jogou o master deste turno.") };
        if (cost > s.pool) return { ...s, log: note(s, `pool insuficiente para ${card.name}.`) };
        return drawOne({ ...s, hand: rest, ash: [card, ...s.ash], pool: s.pool - cost, masterUsed: true, log: note(s, `jogou ${card.name}${cost ? ` (−${cost} pool)` : ""} e repôs.`) });
      }
      if (isAction(card)) {
        if (s.phase !== 2) return { ...s, log: note(s, `${card.name} é usada na fase de servos.`) };
        const actor = s.ready.find((v) => !v.locked);
        if (!actor) return { ...s, log: note(s, "nenhum vampiro desvirado para agir.") };
        if (cost > s.pool) return { ...s, log: note(s, `pool insuficiente para ${card.name}.`) };
        return drawOne({
          ...s,
          hand: rest,
          ash: [card, ...s.ash],
          pool: s.pool - cost,
          ready: s.ready.map((v) => (v.key === actor.key ? { ...v, locked: true } : v)),
          log: note(s, `${actor.name} agiu com ${card.name}${cost ? ` (−${cost} pool)` : ""} e virou.`),
        });
      }
      // Reações, combates e modificadores: jogadas durante ações (suas ou dos outros).
      if (cost > s.pool) return { ...s, log: note(s, `pool insuficiente para ${card.name}.`) };
      return drawOne({ ...s, hand: rest, ash: [card, ...s.ash], pool: s.pool - cost, log: note(s, `jogou ${card.name} (${typeLabel(card.types).toLowerCase()}) e repôs.`) });
    });

  const vampAct = (key: number, kind: "caçar" | "bleed") =>
    update((s) => {
      const v = s.ready.find((x) => x.key === key);
      if (!v || v.locked || s.phase !== 2) return s;
      return {
        ...s,
        ready: s.ready.map((x) => (x.key === key ? { ...x, locked: true, blood: kind === "caçar" ? Math.min(x.capacity ?? 99, x.blood + 1) : x.blood } : x)),
        log: note(s, kind === "caçar" ? `${v.name} caçou (+1 sangue) e virou.` : `${v.name} fez bleed na presa e virou.`),
      };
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
  const fromCrypt = () =>
    update((s) => {
      if (s.phase !== 3 || s.transfers < 4 || s.pool < 2 || !s.crypt.length) return s;
      return { ...s, transfers: s.transfers - 4, pool: s.pool - 1, crypt: s.crypt.slice(1), uncontrolled: [...s.uncontrolled, { ...s.crypt[0], blood: 0 }], log: note(s, `trouxe ${s.crypt[0].name} da cripta (4 transferências e 1 de pool).`) };
    });
  const extraDraw = () => update((s) => ({ ...drawOne(s), log: note(s, "comprou 1 carta por efeito.") }));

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
            {ph === 3 && <span title="Transferências"><small>transf.</small><b>{g.transfers}</b></span>}
            <span title="Biblioteca"><small>bibl.</small><b>{g.library.length}</b></span>
            <span title="Cinzas"><small>cinzas</small><b>{g.ash.length}</b></span>
          </div>
        </div>
        <p className="ht-tip-line">{PHASES[ph].tip}</p>

        <p className="ht-zone">Em jogo · {g.ready.length} {g.ready.length === 1 ? "vampiro" : "vampiros"}</p>
        <div className="ht-row">
          {g.ready.length === 0 && <p className="ht-empty">Nenhum vampiro em jogo ainda. Traga um na fase de influência.</p>}
          {g.ready.map((v) => (
            <div key={v.key} className={`ht-card ${v.locked ? "locked" : ""}`}>
              <CardArt name={v.name} src={v.img} crypt />
              <span className="ht-cap" title="Sangue">{v.blood}</span>
              <small>{v.name}</small>
              {ph === 2 && !v.locked && (
                <span className="ht-vbtns">
                  <button type="button" onClick={() => vampAct(v.key, "bleed")}>Bleed</button>
                  <button type="button" onClick={() => vampAct(v.key, "caçar")}>Caçar</button>
                </span>
              )}
              {v.locked && <em>virado</em>}
            </div>
          ))}
        </div>

        <p className="ht-zone">
          Região não controlada · {g.uncontrolled.length}
          {ph === 3 && g.crypt.length > 0 && (
            <button type="button" className="ht-mini" onClick={fromCrypt} disabled={g.transfers < 4 || g.pool < 2}>+ Trazer da cripta (4 + 1 pool)</button>
          )}
        </p>
        <div className="ht-row">
          {g.uncontrolled.map((v) => (
            <div key={v.key} className="ht-card">
              <CardArt name={v.name} src={v.img} crypt />
              <span className="ht-cap" title="Sangue / capacidade">{v.blood}/{v.capacity ?? "?"}</span>
              <small>{v.name}</small>
              {ph === 3 && (
                <span className="ht-vbtns">
                  {v.capacity != null && v.blood >= v.capacity ? (
                    <button type="button" className="go" onClick={() => bringIn(v.key)}>Pôr em jogo</button>
                  ) : (
                    <button type="button" onClick={() => transfer(v.key)} disabled={g.transfers < 1 || g.pool < 2}>+1 sangue</button>
                  )}
                </span>
              )}
            </div>
          ))}
        </div>

        <p className="ht-zone">
          Mão · {g.hand.length} cartas
          <span> · {ph === 4 ? "toque para descartar e comprar outra" : "toque numa carta para jogar e repor"}</span>
        </p>
        <div className="ht-row">
          {g.hand.map((c) => (
            <button key={c.key} type="button" className={`ht-card ${c.key === g.fresh ? "new" : ""}`} onClick={() => playCard(c)} title={ph === 4 ? `Descartar ${c.name}` : `Jogar ${c.name}`}>
              <CardArt name={c.name} src={c.img} />
              <small>{c.name}</small>
              <em>
                {c.types.flatMap(typeKeys).map((k) => (
                  <VtesIcon key={k} src={typeIcon(k)} back="circle" />
                ))}
                {typeLabel(c.types)}{c.poolCost ? ` · ${c.poolCost} pool` : ""}</em>
            </button>
          ))}
        </div>

        <div className="ht-ctrl">
          <button type="button" onClick={nextPhase}>{ph < 4 ? `Próxima fase: ${PHASES[ph + 1].name} →` : `Encerrar turno ${g.turn} →`}</button>
          <button type="button" className="secondary" onClick={extraDraw} disabled={!g.library.length}>Comprar 1 carta</button>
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
        <p className="ht-tip">{tip}</p>
      </div>
    </div>
  );
}
