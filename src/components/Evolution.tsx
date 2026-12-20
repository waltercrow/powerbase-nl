import { MONTHS_SHORT } from "@/lib/dates";
import type { MonthPoint } from "@/lib/profile";

const W = 420;
const H = 170;
const PAD = { l: 30, r: 12, t: 14, b: 26 };

function xAt(i: number, n: number) {
  const inner = W - PAD.l - PAD.r;
  return PAD.l + (n === 1 ? inner / 2 : (inner * i) / (n - 1));
}

/** Posição ao fim de cada mês: 1º no topo. */
export function PositionChart({ points }: { points: MonthPoint[] }) {
  const worst = Math.max(2, ...points.map((p) => p.players));
  const y = (pos: number) => PAD.t + ((pos - 1) / (worst - 1)) * (H - PAD.t - PAD.b);
  const ticks = [1, Math.ceil(worst / 2), worst].filter((v, i, a) => a.indexOf(v) === i);
  const n = points.length;
  const segs: string[] = [];
  let open = false;
  points.forEach((p, i) => {
    if (p.position == null) return void (open = false);
    segs.push(`${open ? "L" : "M"}${xAt(i, n).toFixed(1)},${y(p.position).toFixed(1)}`);
    open = true;
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="evo" role="img" aria-label="Posição no ranking ao fim de cada mês">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="grid" />
          <text x={PAD.l - 8} y={y(t) + 4} className="tick" textAnchor="end">{t}º</text>
        </g>
      ))}
      {points.map((p, i) => (
        <text key={p.month} x={xAt(i, n)} y={H - 6} className="tick" textAnchor="middle">{MONTHS_SHORT[p.month - 1]}</text>
      ))}
      <path d={segs.join(" ")} className="line" />
      {points.map((p, i) =>
        p.position == null ? null : (
          <g key={p.month} className="pt">
            <circle cx={xAt(i, n)} cy={y(p.position)} r={14} className="hit" />
            <circle cx={xAt(i, n)} cy={y(p.position)} r={4.5} className="dot" />
            <title>{`${MONTHS_SHORT[p.month - 1]}: ${p.position}º de ${p.players}`}</title>
          </g>
        ),
      )}
      {(() => {
        const i = points.map((p) => p.position != null).lastIndexOf(true);
        if (i < 0) return null;
        const p = points[i];
        return <text x={xAt(i, n)} y={y(p.position!) - 10} className="val" textAnchor="middle">{p.position}º</text>;
      })()}
    </svg>
  );
}

/** GW feitos em cada mês. */
export function GwChart({ points }: { points: MonthPoint[] }) {
  const top = Math.max(1, ...points.map((p) => p.gw));
  const n = points.length;
  const slot = (W - PAD.l - PAD.r) / n;
  const bw = Math.min(26, slot - 6);
  const y = (v: number) => H - PAD.b - (v / top) * (H - PAD.t - PAD.b - 8);
  const best = points.reduce((b, p) => (p.gw > b.gw ? p : b), points[0]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="evo" role="img" aria-label="GW por mês">
      <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} className="axis" />
      {points.map((p, i) => {
        const cx = PAD.l + slot * i + slot / 2;
        const h = H - PAD.b - y(p.gw);
        return (
          <g key={p.month} className="pt">
            <rect x={cx - slot / 2} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} className="hit" />
            {p.gw > 0 && <path d={`M${cx - bw / 2},${H - PAD.b} v${-(h - 4)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 v${h - 4} z`} className="bar" />}
            <text x={cx} y={H - 6} className="tick" textAnchor="middle">{MONTHS_SHORT[p.month - 1]}</text>
            {p === best && p.gw > 0 && <text x={cx} y={y(p.gw) - 6} className="val" textAnchor="middle">{p.gw}</text>}
            <title>{`${MONTHS_SHORT[p.month - 1]}: ${p.gw} GW`}</title>
          </g>
        );
      })}
    </svg>
  );
}
