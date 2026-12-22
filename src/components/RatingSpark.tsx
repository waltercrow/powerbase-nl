import { BASE_RATING, type RatingPoint } from "@/lib/deckStrength";

/** Linha da Força do deck ao longo das mesas, com a linha dos 1500 de referência. */
export function RatingSpark({ points, width = 220, height = 48 }: { points: RatingPoint[]; width?: number; height?: number }) {
  const values = [BASE_RATING, ...points.map((p) => p.rating)];
  const min = Math.min(...values) - 5;
  const max = Math.max(...values) + 5;
  const x = (i: number) => (values.length < 2 ? 0 : (i / (values.length - 1)) * (width - 6) + 3);
  const y = (v: number) => height - 4 - ((v - min) / (max - min)) * (height - 8);
  const path = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values[values.length - 1];
  return (
    <svg className="rating-spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Força ${Math.round(last)} depois de ${points.length} mesas`}>
      <line x1={0} x2={width} y1={y(BASE_RATING)} y2={y(BASE_RATING)} className="base" />
      <path d={path} className={last >= BASE_RATING ? "up" : "down"} />
      <circle cx={x(values.length - 1)} cy={y(last)} r={4} className={last >= BASE_RATING ? "up" : "down"}>
        <title>{`${Math.round(last)} depois de ${points.length} ${points.length === 1 ? "mesa" : "mesas"}`}</title>
      </circle>
    </svg>
  );
}
