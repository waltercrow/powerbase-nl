"use client";

import { useEffect, useRef, useState } from "react";
import { VtesCard, type VtesCardProps } from "@/components/VtesCard";
import { VtesIcon } from "@/components/VtesIcon";
import { discIcon, typeIcon } from "@/lib/vtesIcons";
import { CARD_TYPES, DISCIPLINES, LIBRARY_EXAMPLE, LIBRARY_SPOTS, VAMPIRE_EXAMPLE, VAMPIRE_SPOTS, type Spot } from "@/lib/learn";

/** A imagem da carta (a mesma dos decks) com pontos clicáveis, como um "como ler a carta". */
export function AnatomyUnit({ variant }: { variant: "vampire" | "library" }) {
  const spots = variant === "vampire" ? VAMPIRE_SPOTS : LIBRARY_SPOTS;
  const [on, setOn] = useState<string>(spots[0].key);
  const spot = spots.find((s) => s.key === on)!;
  const ex = variant === "vampire" ? VAMPIRE_EXAMPLE : LIBRARY_EXAMPLE;
  const [scanOk, setScanOk] = useState(true);
  const img = useRef<HTMLImageElement>(null);
  // A imagem pode falhar antes da página ficar interativa; confere ao montar.
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth === 0) setScanOk(false);
  }, []);
  const buttons = spots.map((s: Spot, i) => (
    <button
      key={s.key}
      type="button"
      className={`an-spot ${on === s.key ? "on" : ""}`}
      style={scanOk ? s.box : s.alt}
      onClick={() => setOn(s.key)}
      aria-label={s.label}
      aria-pressed={on === s.key}
    >
      <span>{i + 1}</span>
    </button>
  ));
  return (
    <div className="an">
      <h2>{variant === "vampire" ? "Como ler um vampiro" : "Como ler uma carta da biblioteca"}</h2>
      <p className="an-lead">
        {variant === "vampire"
          ? "Os vampiros ficam na cripta. Toque nos pontos para ver o que cada parte da carta diz."
          : "As cartas da biblioteca formam a sua mão. Toque nos pontos para ver o que cada parte diz."}
      </p>
      <div className="an-grid">
        <div className="an-card">
          {scanOk ? (
            <div className="an-scan">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={img} src={ex.scan} alt={ex.name} onError={() => setScanOk(false)} />
              {buttons}
            </div>
          ) : (
            // Sem a imagem, a carta montada com a moldura e os símbolos oficiais.
            <VtesCard {...(variant === "vampire" ? VAMPIRE_CARD : LIBRARY_CARD)}>{buttons}</VtesCard>
          )}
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
          <p className="an-note">A imagem é a mesma que aparece nos decks. Em outras edições a arte e a moldura mudam, mas as partes ficam nos mesmos lugares.</p>
        </div>
      </div>
    </div>
  );
}

const VAMPIRE_CARD: VtesCardProps = {
  kind: "crypt",
  name: VAMPIRE_EXAMPLE.name,
  art: VAMPIRE_EXAMPLE.art,
  frame: "/vtes/frame/crypt_toreador.webp",
  clan: VAMPIRE_EXAMPLE.clan,
  group: VAMPIRE_EXAMPLE.group,
  capacity: VAMPIRE_EXAMPLE.capacity,
  disciplines: VAMPIRE_EXAMPLE.disciplines,
  text: VAMPIRE_EXAMPLE.text,
};

const LIBRARY_CARD: VtesCardProps = {
  kind: "library",
  name: LIBRARY_EXAMPLE.name,
  art: LIBRARY_EXAMPLE.art,
  frame: "/vtes/frame/lib_reaction.webp",
  types: ["reaction"],
  blood: LIBRARY_EXAMPLE.blood,
  requires: ["dom"],
  lines: LIBRARY_EXAMPLE.lines,
};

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
            <VtesIcon src={typeIcon(c.icon)} back="circle" className="ty-icon" />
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
        Disciplinas são os poderes dos vampiros. Na carta do vampiro, o símbolo num círculo é o nível inferior e num losango é o superior. Uma carta de
        disciplina tem um efeito para cada nível; o vampiro usa o efeito do nível que tem.
      </p>
      <div className="ds-example">
        <span>
          <VtesIcon src={discIcon("aus").src} back="circle" /> inferior
        </span>
        <span>
          <VtesIcon src={discIcon("AUS").src} back="diamond" /> superior
        </span>
        <small>Auspex nos dois níveis. Nos decks e listas, o inferior aparece como aus e o superior como AUS.</small>
      </div>
      <ul className="ds-list">
        {DISCIPLINES.map((d) => (
          <li key={d.abbr}>
            <VtesIcon src={discIcon(d.abbr).src} back="circle" title={`${d.name} inferior`} />
            <VtesIcon src={discIcon(d.abbr.toUpperCase()).src} back="diamond" title={`${d.name} superior`} />
            <b>{d.name}</b>
            <small>{d.abbr}</small>
          </li>
        ))}
      </ul>
      <p className="an-note">Algumas aparecem quase só num clã, como Obeah nos Salubri e Valeren nos Salubri antitribu. Passe o dedo ou o mouse num símbolo para ver o nome.</p>
    </div>
  );
}
