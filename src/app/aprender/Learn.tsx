"use client";

import { ActionsUnit, BlockUnit, CheatUnit, RulePageUnit, WalkUnit } from "./RuleUnits";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { saveLearnProgress, unmarkLearnUnit } from "@/app/actions/learn";
import { DAY_CARDS } from "@/lib/cardOfDay";
import { ALL_UNITS, COURSE, type Unit } from "@/lib/course";
import { COMBAT_STEPS, GLOSSARY, PHASES, SEATS, type Seat } from "@/lib/learn";
import { AnatomyUnit, DisciplinesUnit, TypesUnit } from "./CardUnits";
import { PhaseAnim } from "./PhaseAnim";

const SEAT_POS: { key: Seat; cls: string; icon: string; style: React.CSSProperties }[] = [
  { key: "voce", cls: "me", icon: "★", style: { left: "40%", top: "75%" } },
  { key: "presa", cls: "prey", icon: "🩸", style: { left: "0%", top: "42%" } },
  { key: "predador", cls: "pred", icon: "⚔", style: { left: "80.3%", top: "42%" } },
  { key: "crossPresa", cls: "cross", icon: "↔", style: { left: "13.3%", top: "0%" } },
  { key: "crossPredador", cls: "cross", icon: "↔", style: { left: "67%", top: "0%" } },
];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const STORE = "pb-curso";

export function Learn({ loggedIn, initialDone, hasNeofito, playerId }: { loggedIn: boolean; initialDone: string[]; hasNeofito: boolean; playerId?: number }) {
  const [done, setDone] = useState<Set<string>>(new Set(initialDone));
  const [current, setCurrent] = useState<string>(() => ALL_UNITS.find((u) => !initialDone.includes(u.key))?.key ?? ALL_UNITS[0].key);
  const [neofito, setNeofito] = useState(hasNeofito);
  const [celebrate, setCelebrate] = useState(false);
  const [help, setHelp] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const top = useRef<HTMLDivElement>(null);

  // Junta o progresso guardado neste aparelho com o da conta.
  useEffect(() => {
    let local: string[] = [];
    try {
      local = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    } catch {}
    const merged = new Set([...initialDone, ...local]);
    setDone(merged);
    if (!initialDone.length) setCurrent(ALL_UNITS.find((u) => !merged.has(u.key))?.key ?? ALL_UNITS[0].key);
    if (loggedIn && local.some((u) => !initialDone.includes(u))) {
      saveLearnProgress([...merged]).then((r) => {
        if (r?.justEarned) setCelebrate(true);
        if (r) setNeofito(r.neofito);
      });
    }
    // Só ao abrir a página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (help) dialog.current?.showModal();
    else dialog.current?.close();
  }, [help]);

  const persist = (next: Set<string>) => {
    setDone(next);
    try {
      localStorage.setItem(STORE, JSON.stringify([...next]));
    } catch {}
  };
  const idx = ALL_UNITS.findIndex((u) => u.key === current);
  const unit = ALL_UNITS[idx];
  const mod = COURSE.find((m) => m.units.some((u) => u.key === current))!;
  const go = (key: string) => {
    setCurrent(key);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const complete = () => {
    const next = new Set(done).add(unit.key);
    persist(next);
    if (loggedIn) {
      saveLearnProgress([unit.key]).then((r) => {
        if (r?.justEarned) setCelebrate(true);
        if (r) setNeofito(r.neofito);
      });
    } else if (next.size === ALL_UNITS.length) setCelebrate(true);
    const after = ALL_UNITS.slice(idx + 1).find((u) => !next.has(u.key)) ?? ALL_UNITS[idx + 1];
    if (after) go(after.key);
  };
  const undo = () => {
    const next = new Set(done);
    next.delete(unit.key);
    persist(next);
    if (loggedIn) unmarkLearnUnit(unit.key);
  };

  const total = ALL_UNITS.length;
  const count = ALL_UNITS.filter((u) => done.has(u.key)).length;
  const results = useMemo(() => {
    const q = norm(query.trim());
    const terms = GLOSSARY.map((g) => ({ ...g, kind: "Termo" }));
    const cards = DAY_CARDS.map((c) => ({ term: c.name, text: c.rule, kind: c.kind }));
    return q ? [...terms, ...cards].filter((r) => norm(`${r.term} ${r.text}`).includes(q)) : terms;
  }, [query]);

  return (
    <div className="ap" ref={top}>
      <header className="ap-head">
        <div>
          <p className="mk-kicker">Aprender · curso de VTES</p>
          <h1>Aprenda a jogar</h1>
          <p className="ap-lead">Um passo de cada vez: a mesa, as cartas, o turno, o combate e como montar o seu deck. Quem termina o curso ganha a conquista <b>Neófito</b>.</p>
        </div>
        <div className={`ap-badge ${neofito ? "earned" : ""}`}>
          <span className="ap-badge-icon">✦</span>
          <div>
            <b>Neófito</b>
            <small>{neofito ? "Conquista ganha" : `${count} de ${total} unidades`}</small>
            <span className="bar gold"><i style={{ width: `${(count / total) * 100}%` }} /></span>
          </div>
        </div>
      </header>

      {celebrate && (
        <div className="ap-celebrate" role="status">
          <span className="ap-badge-icon big">✦</span>
          <div>
            <h2>Você concluiu o curso!</h2>
            {loggedIn ? (
              <p>A conquista <b>Neófito</b> já está no seu perfil. <Link href={`/jogadores/${playerId}`}>Ver meu perfil →</Link></p>
            ) : (
              <p>Entre na sua conta para ganhar a conquista <b>Neófito</b>: o seu progresso deste aparelho vai junto. <Link href="/entrar">Entrar →</Link></p>
            )}
          </div>
          <button type="button" className="secondary" onClick={() => setCelebrate(false)}>Fechar</button>
        </div>
      )}

      <div className="ap-course">
        <nav className="ap-side" aria-label="Módulos do curso">
          {COURSE.map((m, mi) => {
            const mdone = m.units.filter((u) => done.has(u.key)).length;
            return (
              <div key={m.key} className={`ap-mod ${m.key === mod.key || m.key === expanded ? "open" : ""}`}>
                <button type="button" className="ap-mod-head" onClick={() => setExpanded(expanded === m.key ? null : m.key)} aria-expanded={m.key === mod.key || m.key === expanded}>
                  <span className="ap-mod-n">{mdone === m.units.length ? "✓" : mi + 1}</span>
                  <div>
                    <b>{m.title}</b>
                    <small>{mdone} de {m.units.length}</small>
                  </div>
                </button>
                <ol>
                  {m.units.map((u) => (
                    <li key={u.key}>
                      <button type="button" className={`${u.key === current ? "on" : ""} ${done.has(u.key) ? "done" : ""}`} onClick={() => go(u.key)}>
                        <i>{done.has(u.key) ? "✓" : ""}</i>
                        {u.title}
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </nav>

        <section className="ap-unit">
          <p className="mk-kicker">
            Módulo {COURSE.indexOf(mod) + 1} · {mod.title} · unidade {mod.units.indexOf(unit) + 1} de {mod.units.length}
          </p>
          <UnitView unit={unit} onJump={go} />
          <footer className="ap-unit-foot">
            {idx > 0 ? (
              <button type="button" className="secondary" onClick={() => go(ALL_UNITS[idx - 1].key)}>← Anterior</button>
            ) : <span />}
            {done.has(unit.key) ? (
              <div className="ap-unit-done">
                <button type="button" className="ap-undo" onClick={undo}>✓ Concluída · desfazer</button>
                {ALL_UNITS[idx + 1] && <button type="button" onClick={() => go(ALL_UNITS[idx + 1].key)}>Próxima →</button>}
              </div>
            ) : (
              <button type="button" onClick={complete}>{idx === total - 1 ? "Concluir o curso ✦" : "Concluir e continuar →"}</button>
            )}
          </footer>
        </section>
      </div>

      <button type="button" className="ap-help" onClick={() => setHelp(true)} aria-label="Glossário e busca de regras">?</button>
      <dialog ref={dialog} className="ap-dialog" onClose={() => setHelp(false)} onClick={(e) => e.target === dialog.current && setHelp(false)}>
        <div className="ap-dialog-head">
          <h2>Glossário e regras</h2>
          <button type="button" className="secondary" onClick={() => setHelp(false)} aria-label="Fechar">✕</button>
        </div>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Busque um termo ou carta: stealth, Deflection, torpor..." autoFocus />
        <dl className="ap-gloss">
          {results.length === 0 && <p className="faint">Nada encontrado. Tente outra palavra.</p>}
          {results.map((r) => (
            <div key={r.term}>
              <dt>{r.term} <small>{r.kind}</small></dt>
              <dd>{r.text}</dd>
            </div>
          ))}
        </dl>
        <p className="faint ap-dialog-foot">Uma carta nova aparece todo dia no <Link href="/market-square">Market Square</Link>.</p>
      </dialog>
    </div>
  );
}

function UnitView({ unit, onJump }: { unit: Unit; onJump: (key: string) => void }) {
  if (unit.kind === "table") return <TableUnit />;
  if (unit.kind === "phase") return <PhaseUnit phase={unit.phase} onJump={onJump} />;
  if (unit.kind === "combat") return <CombatUnit />;
  if (unit.kind === "anatomy") return <AnatomyUnit key={unit.variant} variant={unit.variant} />;
  if (unit.kind === "types") return <TypesUnit />;
  if (unit.kind === "disciplines") return <DisciplinesUnit />;
  if (unit.kind === "actions") return <ActionsUnit />;
  if (unit.kind === "block") return <BlockUnit />;
  if (unit.kind === "rules") return <RulePageUnit key={unit.page} page={unit.page} />;
  if (unit.kind === "walk") return <WalkUnit />;
  if (unit.kind === "cheat") return <CheatUnit />;
  return (
    <div className="ap-text-unit">
      <h2>{unit.title}</h2>
      {unit.fourTable && <FourTable />}
      <p>{unit.text}</p>
    </div>
  );
}

function TableUnit() {
  const [seat, setSeat] = useState<Seat>("crossPresa");
  const s = SEATS[seat];
  return (
    <section className="ap-hero">
      <div>
        <h2>Sente-se à mesa</h2>
        <p className="ap-lead">No VTES cada lugar da mesa tem um papel. Toque num assento para entender quem você ataca, quem ataca você e por que os jogadores do outro lado também importam.</p>
        <div className="ap-explain" aria-live="polite">
          <b>{s.title}</b> <span>· {s.sub}</span>
          <p>{s.text}</p>
        </div>
        <div className="ap-legend">
          <span><i className="red" />seu bleed</span>
          <span><i className="gray" />quem ameaça você</span>
          <span><i className="blue" />bleed redirecionado</span>
        </div>
      </div>
      <div className="ap-table">
        <div className="ap-felt"><span>Presa à esquerda · predador à direita</span></div>
        <svg className="ap-arrows" viewBox="0 0 600 400" aria-hidden>
          <defs>
            <marker id="ar" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8z" fill="#c4182f" /></marker>
            <marker id="ag" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8z" fill="#8a8a8a" /></marker>
            <marker id="ab" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8z" fill="#6a8ab0" /></marker>
          </defs>
          <path d="M262,330 Q140,320 112,250" stroke="#c4182f" strokeWidth="3" fill="none" markerEnd="url(#ar)" />
          <path d="M488,250 Q460,320 338,330" stroke="#8a8a8a" strokeWidth="2.5" strokeDasharray="7 6" fill="none" markerEnd="url(#ag)" />
          <path d="M120,190 Q160,110 300,95 Q430,90 470,130" stroke="#6a8ab0" strokeWidth="2.5" strokeDasharray="2 6" strokeLinecap="round" fill="none" markerEnd="url(#ab)" />
        </svg>
        {SEAT_POS.map((x) => (
          <button key={x.key} type="button" className={`ap-seat ${x.cls} ${seat === x.key ? "sel" : ""}`} style={x.style} onClick={() => setSeat(x.key)} aria-pressed={seat === x.key}>
            <span className="disc">{x.icon}</span>
            <b>{SEATS[x.key].title}</b>
            <small>{SEATS[x.key].sub.replace(" · ", "\n")}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function PhaseUnit({ phase, onJump }: { phase: number; onJump: (key: string) => void }) {
  const [action, setAction] = useState<string | null>(null);
  const p = PHASES[phase];
  return (
    <div>
      <div className="ap-phases" role="tablist" aria-label="Fases do turno">
        {PHASES.map((ph, i) => (
          <button key={ph.n} type="button" role="tab" aria-selected={i === phase} className={`ap-ph ${i === phase ? "on" : ""}`} onClick={() => { setAction(null); onJump(`fase${ph.n}`); }}>
            <span className="n">{ph.n} · {ph.en}</span>
            <b>{ph.name}</b>
            <small>{ph.short}</small>
          </button>
        ))}
      </div>
      <div className="ap-phbody">
        <PhaseAnim phase={phase} />
        <div className="ap-phhead">
          <h2>{p.name}: {p.title.toLowerCase()}</h2>
        </div>
        <div className="ap-phcols">
          <div>
            <p className="ap-label">O que você faz</p>
            <ol className="ap-does">
              {p.does.map((d) => <li key={d}>{d}</li>)}
            </ol>
            {p.watch && <p className="ap-watch"><b>Atenção:</b> {p.watch}</p>}
          </div>
          <div>
            <p className="ap-label">{p.exampleTitle}</p>
            <ol className="ap-steps">
              {p.example.map((e) => <li key={e}>{e}</li>)}
            </ol>
          </div>
        </div>
        {p.actions && (
          <div className="ap-actbox">
            <p className="ap-label">Ações mais comuns · toque para ver</p>
            <div className="ap-acts">
              {p.actions.map((a) => (
                <button key={a.name} type="button" className={`ap-chip ${a.red ? "red" : ""} ${action === a.name ? "on" : ""}`} onClick={() => setAction(action === a.name ? null : a.name)}>
                  {a.name}
                </button>
              ))}
            </div>
            {action && <p className="ap-act-text">{p.actions.find((a) => a.name === action)?.text}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function CombatUnit() {
  const [step, setStep] = useState(0);
  return (
    <section className="ap-combat">
      <div>
        <h2 className="ap-h2">Quando os servos se enfrentam</h2>
        <ol className="ap-cb-steps">
          {COMBAT_STEPS.map((c, i) => (
            <li key={c.title}>
              <button type="button" className={i === step ? "on" : undefined} onClick={() => setStep(i)}>
                <span>{i + 1}</span>
                {c.title}
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div className="ap-cb-stage">
        <div className={`ap-cb-arena s${step}`}>
          <div className="ap-cb-fighter me"><span>Seu vampiro</span><i className="blood">{step >= 3 ? 1 : 3}</i></div>
          <div className="ap-cb-range"><span>{step === 0 ? "curta distância" : step <= 3 ? "longa distância" : "fim do combate"}</span></div>
          <div className="ap-cb-fighter them"><span>Bloqueador</span>{step === 2 && <em className="ap-cb-shot" />}</div>
        </div>
        <h3>{COMBAT_STEPS[step].title}</h3>
        <p>{COMBAT_STEPS[step].text}</p>
        <p className="ap-cb-scene"><b>Na mesa:</b> {COMBAT_STEPS[step].scene}</p>
        <div className="ap-nav">
          {step > 0 && <button type="button" className="secondary" onClick={() => setStep(step - 1)}>← Voltar</button>}
          {step < COMBAT_STEPS.length - 1 && <button type="button" onClick={() => setStep(step + 1)}>Próximo passo →</button>}
        </div>
      </div>
    </section>
  );
}

/** Mesa de 4 jogadores: um só cross-table. */
function FourTable() {
  return (
    <svg className="ap-four" viewBox="0 0 320 200" role="img" aria-label="Mesa de 4 jogadores: você embaixo, presa à esquerda, predador à direita e um cross-table em cima">
      <ellipse cx="160" cy="100" rx="96" ry="58" fill="#17301f" stroke="#3a2414" strokeWidth="8" />
      <path d="M140,168 Q70,160 58,118" stroke="#c4182f" strokeWidth="2.5" fill="none" markerEnd="url(#f4r)" />
      <path d="M262,118 Q250,160 180,168" stroke="#8a8a8a" strokeWidth="2" strokeDasharray="6 5" fill="none" markerEnd="url(#f4g)" />
      <defs>
        <marker id="f4r" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8z" fill="#c4182f" /></marker>
        <marker id="f4g" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8z" fill="#8a8a8a" /></marker>
      </defs>
      {[
        { x: 160, y: 176, t: "Você", c: "#b89b6a" },
        { x: 40, y: 100, t: "Presa", c: "#c4182f" },
        { x: 280, y: 100, t: "Predador", c: "#8a8a8a" },
        { x: 160, y: 22, t: "Cross-table", c: "#6a8ab0" },
      ].map((p) => (
        <g key={p.t}>
          <circle cx={p.x} cy={p.y} r="17" fill="#1b171c" stroke={p.c} strokeWidth="2" />
          <text x={p.x} y={p.y + (p.y > 150 ? -24 : p.y < 40 ? 32 : 32)} textAnchor="middle" fontSize="11" fill="#d8c9c4">{p.t}</text>
        </g>
      ))}
    </svg>
  );
}
