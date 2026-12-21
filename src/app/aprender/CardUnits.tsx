"use client";

import { useState } from "react";
import { CARD_TYPES, DISCIPLINES, LIBRARY_EXAMPLE, LIBRARY_SPOTS, VAMPIRE_EXAMPLE, VAMPIRE_SPOTS, type Spot } from "@/lib/learn";

/** Carta em esquema com pontos clicáveis, como um "como ler a carta". */
export function AnatomyUnit({ variant }: { variant: "vampire" | "library" }) {
  const spots = variant === "vampire" ? VAMPIRE_SPOTS : LIBRARY_SPOTS;
  const [on, setOn] = useState<string>(spots[0].key);
  const spot = spots.find((s) => s.key === on)!;
  return (
    <div className="an">
      <h2>{variant === "vampire" ? "Como ler um vampiro" : "Como ler uma carta da biblioteca"}</h2>
      <p className="an-lead">
        {variant === "vampire"
          ? "Os vampiros ficam na cripta. Toque nos pontos para ver o que cada parte da carta diz."
          : "As cartas da biblioteca formam a sua mão. Toque nos pontos para ver o que cada parte diz."}
      </p>
      <div className="an-grid">
        <div className={`an-card ${variant}`}>
          {variant === "vampire" ? <VampireFace /> : <LibraryFace />}
          {spots.map((s: Spot, i) => (
            <button
              key={s.key}
              type="button"
              className={`an-spot ${on === s.key ? "on" : ""}`}
              style={s.box}
              onClick={() => setOn(s.key)}
              aria-label={s.label}
              aria-pressed={on === s.key}
            >
              <span>{i + 1}</span>
            </button>
          ))}
        </div>
        <div className="an-side">
          <ol className="an-list">
            {spots.map((s, i) => (
              <li key={s.key}>
                <button type="button" className={on === s.key ? "on" : undefined} onClick={() => setOn(s.key)}>
                  <span>{i + 1}</span>
                  {s.label}
                </button>
              </li>
            ))}
          </ol>
          <div className="an-info" aria-live="polite">
            <b>{spot.label}</b>
            <p>{spot.text}</p>
          </div>
          <p className="an-note">Desenho em esquema, com o texto oficial da carta. A posição de cada parte muda um pouco entre as edições.</p>
        </div>
      </div>
    </div>
  );
}

function VampireFace() {
  const v = VAMPIRE_EXAMPLE;
  return (
    <>
      <div className="an-name">{v.name}</div>
      <div className="an-icon clan">T</div>
      <div className="an-discs">
        {v.disciplines.map((d) => (
          <span key={d} className={d === d.toUpperCase() ? "sup" : undefined}>{d}</span>
        ))}
      </div>
      <div className="an-art" />
      <div className="an-group">G{v.group}</div>
      <div className="an-text">{v.text}</div>
      <div className="an-cap">{v.capacity}</div>
    </>
  );
}

function LibraryFace() {
  const l = LIBRARY_EXAMPLE;
  return (
    <>
      <div className="an-name">{l.name}</div>
      <div className="an-icon type">↺</div>
      <div className="an-cost">●{l.blood}</div>
      <div className="an-icon req">dom</div>
      <div className="an-art lib" />
      <div className="an-text lib">
        {l.lines.map((t) => <p key={t}>{t}</p>)}
      </div>
    </>
  );
}

export function TypesUnit() {
  const [on, setOn] = useState(0);
  const t = CARD_TYPES[on];
  return (
    <div className="an">
      <h2>Os tipos de carta</h2>
      <p className="an-lead">O símbolo no canto da carta diz o tipo, e o tipo diz quando ela pode ser jogada.</p>
      <div className="ty-grid">
        {CARD_TYPES.map((c, i) => (
          <button key={c.name} type="button" className={`ty ${i === on ? "on" : ""}`} onClick={() => setOn(i)}>
            <span className="ty-icon">{c.icon}</span>
            <b>{c.name}</b>
            <small>{c.en}</small>
          </button>
        ))}
      </div>
      <div className="an-info big" aria-live="polite">
        <b>{t.name} <small>{t.en}</small></b>
        <p>{t.text}</p>
      </div>
    </div>
  );
}

export function DisciplinesUnit() {
  return (
    <div className="an">
      <h2>Disciplinas</h2>
      <p className="an-lead">
        Disciplinas são os poderes dos vampiros. Na carta do vampiro, a sigla em minúsculas é o nível inferior e em maiúsculas é o superior. Uma carta de
        disciplina tem um efeito para cada nível; o vampiro usa o efeito do nível que tem.
      </p>
      <div className="ds-example">
        <span>aus</span> inferior · <span className="sup">AUS</span> superior
      </div>
      <ul className="ds-list">
        {DISCIPLINES.map((d) => (
          <li key={d.abbr}>
            <span>{d.abbr}</span>
            {d.name}
          </li>
        ))}
      </ul>
      <p className="an-note">Estas são as mais comuns. Há outras de clãs e criaturas específicas, como Obeah, Valeren e Abombwe.</p>
    </div>
  );
}
