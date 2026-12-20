"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { DAY_CARDS } from "@/lib/cardOfDay";
import { GLOSSARY, PHASES, SEATS, TRACKS, type Seat } from "@/lib/learn";

const SEAT_POS: { key: Seat; cls: string; icon: string; style: React.CSSProperties }[] = [
  { key: "voce", cls: "me", icon: "★", style: { left: "40%", top: "75%" } },
  { key: "presa", cls: "prey", icon: "🩸", style: { left: "0%", top: "42%" } },
  { key: "predador", cls: "pred", icon: "⚔", style: { left: "80.3%", top: "42%" } },
  { key: "crossPresa", cls: "cross", icon: "↔", style: { left: "13.3%", top: "0%" } },
  { key: "crossPredador", cls: "cross", icon: "↔", style: { left: "67%", top: "0%" } },
];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function Learn() {
  const [seat, setSeat] = useState<Seat>("crossPresa");
  const [phase, setPhase] = useState(2);
  const [action, setAction] = useState<string | null>(null);
  const [track, setTrack] = useState<string | null>(null);
  const [read, setRead] = useState<Record<string, boolean>>({});
  const [help, setHelp] = useState(false);
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setRead(JSON.parse(localStorage.getItem("pb-licoes") ?? "{}"));
    } catch {}
  }, []);
  useEffect(() => {
    if (help) dialog.current?.showModal();
    else dialog.current?.close();
  }, [help]);

  const markRead = (key: string) => {
    const next = { ...read, [key]: !read[key] };
    setRead(next);
    try {
      localStorage.setItem("pb-licoes", JSON.stringify(next));
    } catch {}
  };

  const p = PHASES[phase];
  const s = SEATS[seat];
  const openTrack = TRACKS.find((t) => t.key === track);
  const results = useMemo(() => {
    const q = norm(query.trim());
    const terms = GLOSSARY.map((g) => ({ ...g, kind: "Termo" }));
    const cards = DAY_CARDS.map((c) => ({ term: c.name, text: c.rule, kind: c.kind }));
    const all = [...terms, ...cards];
    return q ? all.filter((r) => norm(`${r.term} ${r.text}`).includes(q)) : terms;
  }, [query]);

  return (
    <div className="ap">
      <section className="ap-hero">
        <div>
          <p className="mk-kicker">Aprender</p>
          <h1>Sente-se à mesa</h1>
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

      <div className="ap-phases" role="tablist">
        {PHASES.map((ph, i) => (
          <button
            key={ph.n}
            type="button"
            role="tab"
            aria-selected={i === phase}
            className={`ap-ph ${i === phase ? "on" : ""}`}
            onClick={() => {
              setPhase(i);
              setAction(null);
            }}
          >
            <span className="n">{ph.n}</span>
            <b>{ph.name}</b>
            <small>{ph.short}</small>
          </button>
        ))}
      </div>
      <div className="ap-phbody">
        <div>
          <p className="mk-kicker">Fase {p.n} · {p.name}</p>
          <h2>{p.title}</h2>
          <p className="ap-text">{p.text}</p>
          {p.actions && (
            <>
              <div className="ap-acts">
                {p.actions.map((a) => (
                  <button key={a.name} type="button" className={`ap-chip ${a.red ? "red" : ""} ${action === a.name ? "on" : ""}`} onClick={() => setAction(action === a.name ? null : a.name)}>
                    {a.name}
                  </button>
                ))}
              </div>
              <p className="ap-act-text">{action ? p.actions.find((a) => a.name === action)?.text : "Toque numa ação para ver como ela funciona."}</p>
            </>
          )}
        </div>
        <div>
          <p className="ap-label">{p.exampleTitle}</p>
          <ol className="ap-steps">
            {p.example.map((e) => <li key={e}>{e}</li>)}
          </ol>
          <div className="ap-nav">
            {phase > 0 && <button type="button" className="secondary" onClick={() => { setPhase(phase - 1); setAction(null); }}>← Fase {phase}</button>}
            {phase < PHASES.length - 1 ? (
              <button type="button" onClick={() => { setPhase(phase + 1); setAction(null); }}>Fase {phase + 2}: {PHASES[phase + 1].name} →</button>
            ) : (
              <button type="button" onClick={() => { setPhase(0); setAction(null); }}>Fim do turno · a vez passa para a presa ↻</button>
            )}
          </div>
        </div>
      </div>

      <h2 className="ap-h2">Trilhas</h2>
      <div className="ap-doors">
        {TRACKS.map((t) => {
          const done = t.lessons.filter((_, i) => read[`${t.key}-${i}`]).length;
          return (
            <button
              key={t.key}
              type="button"
              className={`ap-door ${t.tone} ${track === t.key ? "on" : ""}`}
              onClick={() => {
                setTrack(track === t.key ? null : t.key);
                setTimeout(() => trackRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
              }}
            >
              <span className="mk-kicker">{done} de {t.lessons.length} lições</span>
              <h3>{t.title}</h3>
              <p>{t.sub}</p>
              <span className="bar gold"><i style={{ width: `${(done / t.lessons.length) * 100}%` }} /></span>
            </button>
          );
        })}
      </div>
      <div ref={trackRef}>
        {openTrack && (
          <ol className="ap-lessons">
            {openTrack.lessons.map((l, i) => {
              const key = `${openTrack.key}-${i}`;
              return (
                <li key={key} className={read[key] ? "read" : undefined}>
                  <h3>{l.title}</h3>
                  <p>{l.text}</p>
                  <button type="button" className="secondary" onClick={() => markRead(key)}>{read[key] ? "✓ Lida" : "Marcar como lida"}</button>
                </li>
              );
            })}
          </ol>
        )}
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
