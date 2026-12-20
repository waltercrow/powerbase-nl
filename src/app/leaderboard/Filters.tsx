"use client";

import { useRouter } from "next/navigation";

type Option = { value: string; label: string };

/** Seletores de período e de mínimo de mesas; trocam a página ao escolher. */
export function Filters({ periods, period, minimum }: { periods: Option[]; period: string; minimum: number }) {
  const router = useRouter();
  const go = (p: string, m: number) => router.push(`/leaderboard?periodo=${p}${m ? `&minimo=${m}` : ""}`);
  return (
    <div className="lb-filters">
      <select aria-label="Período" value={period} onChange={(e) => go(e.target.value, minimum)}>
        {periods.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <select aria-label="Mínimo de mesas" value={minimum} onChange={(e) => go(period, Number(e.target.value))}>
        {[0, 5, 10, 15, 20].map((m) => (
          <option key={m} value={m}>
            {m ? `Mínimo ${m} mesas` : "Sem mínimo"}
          </option>
        ))}
      </select>
    </div>
  );
}
