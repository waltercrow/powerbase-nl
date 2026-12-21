"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CardArt } from "@/components/CardArt";

export type TestCrypt = { id: number; name: string; count: number; capacity: number | null; disciplines: string[]; img: string };
export type TestLib = { id: number; name: string; count: number; types: string[]; img: string };

type Card<T> = T & { key: number };
type Totals = { hands: number; noAction: number; withReaction: number; masters: number; opened: Record<string, number>; caps?: number[][] };

/** Transferências no turno: no primeiro turno o 1º jogador tem 1, o 2º tem 2, o 3º tem 3; depois todos têm 4. */
const transfers = (seat: number, turn: number) => (turn === 1 ? Math.min(seat, 4) : 4);

/** Em que turno cada vampiro entra em jogo, pondo as transferências sempre no mais barato primeiro. */
export function influenceTurns(caps: number[], seat: number, maxTurns = 15): number[] {
  const need = caps.filter((c) => c > 0).sort((a, b) => a - b);
  const out: number[] = [];
  let i = 0;
  let filled = 0;
  for (let turn = 1; turn <= maxTurns && i < need.length; turn++) {
    let t = transfers(seat, turn);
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

/** Testa a mão inicial: 4 vampiros da cripta e 7 cartas da biblioteca, como no começo de uma partida. */
export function HandTester({ deckId, crypt, library }: { deckId: number; crypt: TestCrypt[]; library: TestLib[] }) {
  const cryptCards = useMemo(() => expand(crypt), [crypt]);
  const libCards = useMemo(() => expand(library), [library]);
  const storeKey = `pb-mao-${deckId}`;

  const [uncontrolled, setUncontrolled] = useState<Card<TestCrypt>[]>([]);
  const [hand, setHand] = useState<Card<TestLib>[]>([]);
  const [deck, setDeck] = useState<Card<TestLib>[]>([]);
  const [played, setPlayed] = useState<Card<TestLib>[]>([]);
  const [fresh, setFresh] = useState<number | null>(null);
  const [turn, setTurn] = useState(1);
  const [totals, setTotals] = useState<Totals>(EMPTY);
  const [seat, setSeat] = useState(3);

  // As mais comuns na cripta: são as que contam em "abriu com".
  const mainDisc = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of crypt) for (const d of new Set(c.disciplines.map((x) => x.toLowerCase()))) n.set(d, (n.get(d) ?? 0) + c.count);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d]) => d);
  }, [crypt]);

  const newHand = useCallback(() => {
    const c = shuffle(cryptCards).slice(0, 4);
    const lib = shuffle(libCards);
    const h = lib.slice(0, 7);
    setUncontrolled(c);
    setHand(h);
    setDeck(lib.slice(7));
    setPlayed([]);
    setFresh(null);
    setTurn(1);
    setTotals((prev) => {
      const discs = new Set(c.flatMap((v) => v.disciplines.map((d) => d.toLowerCase())));
      const opened = { ...prev.opened };
      for (const d of mainDisc) if (discs.has(d)) opened[d] = (opened[d] ?? 0) + 1;
      const next = {
        hands: prev.hands + 1,
        noAction: prev.noAction + (h.some(isAction) ? 0 : 1),
        withReaction: prev.withReaction + (h.some((x) => has(x, "Reaction")) ? 1 : 0),
        masters: prev.masters + h.filter((x) => has(x, "Master")).length,
        opened,
        caps: [...(prev.caps ?? []), c.map((v) => v.capacity ?? 0)].slice(-300),
      };
      try {
        localStorage.setItem(storeKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [cryptCards, libCards, mainDisc, storeKey]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storeKey);
      if (saved) setTotals({ ...EMPTY, ...JSON.parse(saved) });
    } catch {}
    newHand();
    // Só ao abrir a aba.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId]);

  const draw = () => {
    if (!deck.length) return;
    setHand((h) => [...h, deck[0]]);
    setFresh(deck[0].key);
    setDeck((d) => d.slice(1));
  };
  // Jogar uma carta: ela sai da mão e você repõe na hora, como no jogo.
  const play = (card: Card<TestLib>) => {
    setPlayed((p) => [...p, card]);
    setHand((h) => [...h.filter((x) => x.key !== card.key), ...(deck[0] ? [deck[0]] : [])]);
    setFresh(deck[0]?.key ?? null);
    setDeck((d) => d.slice(1));
  };
  const nextTurn = () => {
    setTurn((t) => t + 1);
    setPlayed([]);
  };
  const resetStats = () => {
    setTotals(EMPTY);
    try {
      localStorage.removeItem(storeKey);
    } catch {}
  };

  const turnsNow = influenceTurns(uncontrolled.map((c) => c.capacity ?? 0), seat);
  const firstVamp = [...uncontrolled].filter((c) => c.capacity != null).sort((a, b) => a.capacity! - b.capacity!);
  const avgTurn = (k: number) => {
    const list = (totals.caps ?? []).map((cs) => influenceTurns(cs, seat)[k]).filter((x): x is number => x != null);
    return list.length ? (list.reduce((a, b) => a + b, 0) / list.length).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "–";
  };
  const cap = uncontrolled.reduce((s, c) => s + (c.capacity ?? 0), 0);
  const discs = [...new Set(uncontrolled.flatMap((c) => c.disciplines))];
  const discShown = [...new Set(discs.map((d) => d.toLowerCase()))]
    .map((d) => (discs.includes(d.toUpperCase()) ? d.toUpperCase() : d))
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const t = totals;
  const tip =
    t.hands < 5
      ? "Teste algumas mãos para ver as tendências do deck."
      : t.noAction / t.hands >= 0.25
        ? "Muitas mãos começam sem nenhuma ação. Vale trocar um master ou uma reação por mais uma ação barata."
        : t.masters / t.hands >= 2.5
          ? "A mão inicial costuma vir com muitos masters. Eles travam a mão porque só dá para jogar um por turno."
          : t.withReaction / t.hands < 0.5
            ? "Em metade das mãos você não tem reação para se defender. Se o deck depende de bloquear, coloque mais reações."
            : "As mãos testadas estão equilibradas: ações para jogar e reações para se defender.";

  if (!cryptCards.length || !libCards.length) return <p className="faint">O deck precisa ter cripta e biblioteca para testar a mão.</p>;

  return (
    <div className="ht">
      <div className="ht-table">
        <p className="ht-zone">Cripta inicial · {uncontrolled.length} vampiros</p>
        <div className="ht-row">
          {uncontrolled.map((c) => (
            <div key={c.key} className="ht-card">
              <CardArt name={c.name} src={c.img} crypt />
              {c.capacity != null && <span className="ht-cap">{c.capacity}</span>}
              <small>{c.name}</small>
            </div>
          ))}
        </div>
        <p className="ht-zone">
          Mão · {hand.length} cartas · turno {turn}
          <span> · toque numa carta para jogar e repor</span>
        </p>
        <div className="ht-row">
          {hand.map((c) => (
            <button key={c.key} type="button" className={`ht-card ${c.key === fresh ? "new" : ""}`} onClick={() => play(c)} title={`Jogar ${c.name}`}>
              <CardArt name={c.name} src={c.img} />
              <small>{c.name}</small>
              <em>{typeLabel(c.types)}{c.key === fresh ? " · nova" : ""}</em>
            </button>
          ))}
        </div>
        {played.length > 0 && <p className="ht-played">Jogadas neste turno: {played.map((c) => c.name).join(", ")}</p>}
        <div className="ht-ctrl">
          <button type="button" onClick={newHand}>↻ Nova mão</button>
          <button type="button" className="secondary" onClick={draw} disabled={!deck.length}>Comprar 1 carta</button>
          <button type="button" className="secondary" onClick={nextTurn}>Próximo turno</button>
          <span className="faint">{deck.length} na biblioteca</span>
        </div>
      </div>
      <div className="ht-side">
        <section className="panel">
          <h3>Esta mão</h3>
          <div className="ht-seat" role="group" aria-label="Seu lugar na mesa">
            <span>Seu lugar na mesa</span>
            <div>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" className={n === seat ? "on" : undefined} onClick={() => setSeat(n)} aria-pressed={n === seat}>{n}º</button>
              ))}
            </div>
          </div>
          <dl className="ht-kv">
            <div><dt>1º vampiro em jogo</dt><dd>{turnsNow[0] ? `turno ${turnsNow[0]}` : "–"}{firstVamp[0] && <small>{firstVamp[0].name}, cap {firstVamp[0].capacity}</small>}</dd></div>
            <div><dt>2º vampiro em jogo</dt><dd>{turnsNow[1] ? `turno ${turnsNow[1]}` : "–"}{firstVamp[1] && <small>{firstVamp[1].name}, cap {firstVamp[1].capacity}</small>}</dd></div>
            <div><dt>Capacidade na cripta</dt><dd>{cap || "–"}</dd></div>
            <div><dt>Disciplinas</dt><dd>{discShown.join(" ") || "–"}</dd></div>
            <div><dt>Ações</dt><dd>{hand.filter(isAction).length}</dd></div>
            <div><dt>Masters</dt><dd>{hand.filter((c) => has(c, "Master")).length}</dd></div>
            <div><dt>Reações para se defender</dt><dd>{hand.filter((c) => has(c, "Reaction")).length}</dd></div>
          </dl>
        </section>
        <section className="panel">
          <h3>Em {t.hands} {t.hands === 1 ? "mão testada" : "mãos testadas"}</h3>
          <dl className="ht-kv">
            {mainDisc.map((d) => (
              <div key={d}><dt>Abriu com {d.toUpperCase()}</dt><dd>{pct(t.opened[d] ?? 0, t.hands)}</dd></div>
            ))}
            <div><dt>1º vampiro, em média</dt><dd>turno {avgTurn(0)}</dd></div>
            <div><dt>2º vampiro, em média</dt><dd>turno {avgTurn(1)}</dd></div>
            <div><dt>Teve ao menos 1 reação</dt><dd>{pct(t.withReaction, t.hands)}</dd></div>
            <div><dt>Mão sem nenhuma ação</dt><dd>{pct(t.noAction, t.hands)}</dd></div>
            <div><dt>Masters por mão</dt><dd>{t.hands ? (t.masters / t.hands).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "–"}</dd></div>
          </dl>
          {t.hands > 1 && <button type="button" className="ht-reset" onClick={resetStats}>Zerar contagem</button>}
        </section>
        <p className="ht-tip">{tip}</p>
      </div>
    </div>
  );
}
