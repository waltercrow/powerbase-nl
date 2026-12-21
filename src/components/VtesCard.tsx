"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { VtesIcon } from "@/components/VtesIcon";
import { clanIcon, discIcon, typeIcon, type CardTypeKey } from "@/lib/vtesIcons";

/**
 * Carta montada com a moldura oficial, os símbolos e a arte do KRCG. As medidas seguem o
 * compositor de cartas do KRCG (<vtes-card>), para que cada parte fique onde fica na carta impressa.
 * Sem a arte (site fora do ar), a janela da arte fica escura e o resto da carta continua legível.
 */
export type VtesCardProps =
  | {
      kind: "crypt";
      name: string;
      art?: string;
      frame: string;
      clan: string;
      group: string;
      capacity: number;
      disciplines: string[];
      text: string;
      children?: ReactNode;
    }
  | {
      kind: "library";
      name: string;
      art?: string;
      frame: string;
      types: CardTypeKey[];
      blood?: number;
      pool?: number;
      requires?: string[];
      lines: string[];
      children?: ReactNode;
    };

/** Troca [dom] e [DOM] do texto pelos símbolos da disciplina. */
function withIcons(text: string) {
  const parts = text.split(/(\[[a-zA-Z]{3}\])/);
  return parts.map((p, i) => {
    const m = /^\[([a-zA-Z]{3})\]$/.exec(p);
    if (!m) return p;
    const d = discIcon(m[1]);
    return <VtesIcon key={i} src={d.src} back={d.sup ? "diamond" : "circle"} className="vc-inline" title={m[1]} />;
  });
}

export function VtesCard(props: VtesCardProps) {
  const [artOk, setArtOk] = useState(true);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth === 0) setArtOk(false);
  }, []);
  const crypt = props.kind === "crypt";
  return (
    <div className={`vc ${crypt ? "crypt" : "library"}`}>
      <div className="vc-face">
        <div className={`vc-art ${crypt ? "crypt" : "library"}`}>
          {props.art && artOk && (
            // eslint-disable-next-line @next/next/no-img-element
            <img ref={img} src={props.art} alt="" onError={() => setArtOk(false)} />
          )}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="vc-frame" src={props.frame} alt="" />
        <div className="vc-title">{props.name}</div>
        {props.kind === "crypt" ? (
          <>
            <VtesIcon src={clanIcon(props.clan)} back="halo" className="vc-clan" title={props.clan} />
            <div className="vc-discs">
              {props.disciplines.map((d) => {
                const i = discIcon(d);
                return <VtesIcon key={d} src={i.src} back={i.sup ? "diamond" : "circle"} title={d} />;
              })}
            </div>
            <div className="vc-group">G{props.group}</div>
            <div className="vc-text crypt">{props.text}</div>
            <div className="vc-cap">{props.capacity}</div>
          </>
        ) : (
          <>
            <div className="vc-types">
              {props.types.map((t) => (
                <VtesIcon key={t} src={typeIcon(t)} back="circle" title={t} />
              ))}
            </div>
            {props.requires && props.requires.length > 0 && (
              <div className="vc-req">
                {props.requires.map((d) => {
                  const i = discIcon(d);
                  return <VtesIcon key={d} src={i.src} back={i.sup ? "diamond" : "circle"} title={d} />;
                })}
              </div>
            )}
            {props.blood != null && (
              <div className="vc-cost blood">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/vtes/icon/blood-badge.svg" alt="" />
                <span>{props.blood}</span>
              </div>
            )}
            {props.pool != null && (
              <div className="vc-cost pool">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/vtes/icon/pool-badge.svg" alt="" />
                <span>{props.pool}</span>
              </div>
            )}
            <div className="vc-text library">
              {props.lines.map((l) => (
                <p key={l}>{withIcons(l)}</p>
              ))}
            </div>
          </>
        )}
        {props.children}
      </div>
    </div>
  );
}
