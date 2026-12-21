"use client";

import Link from "next/link";
import { useState } from "react";
import { ACTIONS, BLOCK_RULES, CHEAT, RULE_PAGES, WALK, WALK_SEATS, WHEN_BLOCKED, type WalkSeat } from "@/lib/rules";
import { PHASES } from "@/lib/learn";

type MiniSeat = { label: string; sub?: string; tone?: "me" | "block" | "active" | "off"; pool?: number; edge?: boolean };

/** Mesa vista de cima, com você embaixo e a presa à esquerda (a vez passa no sentido horário). */
function MiniTable({ seats, caption }: { seats: MiniSeat[]; caption?: string }) {
  const n = seats.length;
  const pos = seats.map((_, i) => {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / n; // você embaixo, os outros no sentido horário
    return { x: 160 + 118 * Math.cos(a), y: 120 + 72 * Math.sin(a) };
  });
  return (
    <figure className="rt-table">
      <svg viewBox="0 0 320 240" role="img" aria-label={caption ?? "Mesa"}>
        <ellipse cx="160" cy="120" rx="92" ry="52" fill="#17301f" stroke="#3a2414" strokeWidth="8" />
        {seats.map((s, i) => (
          <g key={s.label} className={`rt-seat ${s.tone ?? ""}`}>
            <circle cx={pos[i].x} cy={pos[i].y} r="22" />
            <text x={pos[i].x} y={pos[i].y + (s.pool != null ? -2 : 4)} textAnchor="middle" className="rt-name">
              {s.label}
            </text>
            {s.pool != null && (
              <text x={pos[i].x} y={pos[i].y + 12} textAnchor="middle" className="rt-pool">
                {s.pool}
              </text>
            )}
            {s.sub && (
              <text x={pos[i].x} y={pos[i].y + (pos[i].y > 160 ? 36 : -28)} textAnchor="middle" className="rt-sub">
                {s.sub}
              </text>
            )}
            {s.edge && (
              <g className="rt-edge">
                <rect x={pos[i].x + 12} y={pos[i].y - 26} width="36" height="14" rx="7" />
                <text x={pos[i].x + 30} y={pos[i].y - 16} textAnchor="middle">EDGE</text>
              </g>
            )}
          </g>
        ))}
      </svg>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

const FIVE = ["Você", "Presa", "Cross", "Cross", "Predador"];

export function ActionsUnit() {
  const [on, setOn] = useState(ACTIONS[0].key);
  const a = ACTIONS.find((x) => x.key === on)!;
  const seats: MiniSeat[] = FIVE.map((label, i) => ({
    label,
    tone: i === 0 ? "me" : (a.directed ? i === 1 : i === 1 || i === 4) ? "block" : "off",
  }));
  return (
    <div className="an">
      <h2>Ações e quem pode bloquear</h2>
      <p className="an-lead">Na fase de servos, cada servo desvirado pode fazer uma ação. Estas são as ações que todo servo pode fazer, sem precisar de carta para agir.</p>
      <div className="rt-chips" role="tablist">
        {ACTIONS.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={x.key === on} className={x.key === on ? "on" : undefined} onClick={() => setOn(x.key)}>
            {x.name}
          </button>
        ))}
      </div>
      <div className="rt-grid">
        <div className="an-info big" aria-live="polite">
          <b>
            {a.name} <small>{a.en}</small>
          </b>
          <dl className="rt-facts">
            <div><dt>Custo</dt><dd>{a.cost}</dd></div>
            <div><dt>Tipo</dt><dd>{a.directed ? `Dirigida · alvo: ${a.target.toLowerCase()}` : "Não dirigida"}</dd></div>
            <div><dt>Stealth</dt><dd>{a.stealth ? `+${a.stealth}` : "0"}</dd></div>
            <div><dt>Quem bloqueia</dt><dd>{a.directed ? "Só a presa (o alvo)" : "A presa, depois o predador"}</dd></div>
          </dl>
          <p>{a.result}</p>
        </div>
        <MiniTable seats={seats} caption="Em destaque, quem pode tentar bloquear numa mesa de 5." />
      </div>
      <p className="an-note">Cartas de ação podem mudar o alvo, o custo e o stealth. Com Bum&apos;s Rush, por exemplo, o servo entra em combate com o servo de outro jogador.</p>
    </div>
  );
}

export function BlockUnit() {
  const [stealth, setStealth] = useState(1);
  const [intercept, setIntercept] = useState(0);
  const blocks = intercept >= stealth;
  const Step = ({ label, v, set }: { label: string; v: number; set: (n: number) => void }) => (
    <div className="rt-step">
      <span>{label}</span>
      <button type="button" onClick={() => set(Math.max(0, v - 1))} aria-label={`Menos ${label}`}>−</button>
      <b>{v}</b>
      <button type="button" onClick={() => set(Math.min(5, v + 1))} aria-label={`Mais ${label}`}>+</button>
    </div>
  );
  return (
    <div className="an">
      <h2>Stealth contra intercept</h2>
      <p className="an-lead">Todo bloqueio é uma conta: o intercept de quem bloqueia contra o stealth de quem age. Mude os números e veja o resultado.</p>
      <div className="rt-duel">
        <Step label="Stealth de quem age" v={stealth} set={setStealth} />
        <Step label="Intercept de quem bloqueia" v={intercept} set={setIntercept} />
        <div className={`rt-verdict ${blocks ? "yes" : "no"}`} aria-live="polite">
          {blocks ? `Bloqueia: ${intercept} é pelo menos ${stealth}.` : `Não bloqueia: falta ${stealth - intercept} de intercept.`}
        </div>
      </div>
      <div className="rt-two">
        <div>
          <h3>As regras do bloqueio</h3>
          <ul className="rt-list">{BLOCK_RULES.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div>
          <h3>Quando a ação é bloqueada</h3>
          <ul className="rt-list">{WHEN_BLOCKED.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      </div>
    </div>
  );
}

export function RulePageUnit({ page }: { page: string }) {
  const p = RULE_PAGES[page];
  return (
    <div className="an">
      <h2>{p.title}</h2>
      <p className="an-lead">{p.lead}</p>
      <div className="rt-sections">
        {p.sections.map((s) => (
          <section key={s.h}>
            <h3>{s.h}</h3>
            <ul className="rt-list">{s.items.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
        ))}
      </div>
      {p.example && (
        <div className="rt-example">
          <b>{p.example.title}</b>
          <ol>{p.example.lines.map((t) => <li key={t}>{t}</li>)}</ol>
        </div>
      )}
      {p.link && (
        <p>
          <Link className="btn-ghost" href={p.link.href}>{p.link.label}</Link>
        </p>
      )}
    </div>
  );
}

export function WalkUnit() {
  const [i, setI] = useState(0);
  const s = WALK[i];
  const tone = (k: WalkSeat): MiniSeat["tone"] => (s.blockers?.includes(k) ? "block" : k === s.active ? "active" : k === "voce" ? "me" : undefined);
  // Mesa de 4: você embaixo, Ana (presa) à esquerda, Bruno em cima, Carla (predador) à direita.
  const seats: MiniSeat[] = WALK_SEATS.map((w) => ({ label: w.name, sub: w.role, tone: tone(w.key), pool: s.pools[w.key], edge: s.edge === w.key }));
  return (
    <div className="an">
      <h2>Partida guiada</h2>
      <p className="an-lead">Um turno inteiro, com tudo o que você viu no curso. Avance passo a passo e acompanhe o pool de cada um.</p>
      <div className="rt-walk">
        <MiniTable seats={seats} caption={s.blockers ? "Em destaque, quem pode bloquear." : undefined} />
        <div className="rt-walk-text" aria-live="polite">
          <span className="rt-phase">{s.phase}</span>
          <h3>{s.title}</h3>
          {s.text.map((t) => <p key={t}>{t}</p>)}
          <div className="rt-walk-nav">
            <button type="button" className="secondary" disabled={i === 0} onClick={() => setI(i - 1)}>← Voltar</button>
            <span>{i + 1} de {WALK.length}</span>
            <button type="button" disabled={i === WALK.length - 1} onClick={() => setI(i + 1)}>Próximo →</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CheatUnit() {
  const print = () => {
    document.body.classList.add("print-cola");
    const done = () => {
      document.body.classList.remove("print-cola");
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  };
  return (
    <div className="an">
      <h2>Cola do turno</h2>
      <p className="an-lead">Tudo numa página, para imprimir ou deixar aberto no celular durante a partida.</p>
      <p>
        <button type="button" onClick={print}>Imprimir a cola</button>
      </p>
      <div className="cola">
        <h3 className="cola-title">VTES · cola do turno</h3>
        <section>
          <h4>O turno</h4>
          <ol className="cola-turn">
            {CHEAT.turn.map((t, k) => (
              <li key={t.n}>
                <b>{t.n}. {t.name}</b> <small>{PHASES[k]?.en}</small>
                <span>{t.text}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h4>Ações</h4>
          <table className="cola-table">
            <thead><tr><th>Ação</th><th>Custo</th><th>Stealth</th><th>Bloqueia</th></tr></thead>
            <tbody>
              {ACTIONS.map((a) => (
                <tr key={a.key}><td>{a.name}</td><td>{a.cost}</td><td>{a.stealth ? `+${a.stealth}` : "0"}</td><td>{a.directed ? "Alvo" : "Presa, predador"}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h4>Bloqueio</h4>
          <ul>{CHEAT.block.map((t) => <li key={t}>{t}</li>)}</ul>
          <h4>Combate</h4>
          <ul>{CHEAT.combat.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
        <section>
          <h4>Lembretes</h4>
          <ul>{CHEAT.other.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
      </div>
    </div>
  );
}
