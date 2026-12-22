"use client";

import { TEST_SEASON } from "@/lib/season";
import { useRouter } from "next/navigation";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Filtros da leaderboard: temporada, mês (ou a temporada inteira) e mínimo de mesas. */
export function Filters({ seasons, season, month, minimum, tab }: { seasons: string[]; season: string; month: string; minimum: number; tab: string }) {
  const router = useRouter();
  const go = (s: string, m: string, min: number) => {
    const periodo = s === "tudo" ? "tudo" : m ? `${s}-${m}` : s;
    router.push(`/leaderboard?periodo=${periodo}${min ? `&minimo=${min}` : ""}${tab === "decks" ? "&aba=decks" : ""}`);
  };
  return (
    <div className="lb-filters">
      <label className="lb-filter">
        <span>Temporada</span>
        <select value={season} onChange={(e) => go(e.target.value, "", minimum)}>
          {seasons.map((y) => (
            <option key={y} value={y}>
              {y === String(TEST_SEASON) ? `${y} (teste)` : y}
            </option>
          ))}
          <option value="tudo">Todos os tempos</option>
        </select>
      </label>
      <label className="lb-filter">
        <span>Mês</span>
        <select value={month} disabled={season === "tudo"} onChange={(e) => go(season, e.target.value, minimum)}>
          <option value="">Temporada inteira</option>
          {MONTHS.map((name, i) => {
            const mm = String(i + 1).padStart(2, "0");
            return (
              <option key={mm} value={mm}>
                {name}
              </option>
            );
          })}
        </select>
      </label>
      <label className="lb-filter">
        <span>Mínimo de mesas</span>
        <select value={minimum} onChange={(e) => go(season, month, Number(e.target.value))}>
          {[0, 5, 10, 15, 20].map((m) => (
            <option key={m} value={m}>
              {m ? `${m} mesas` : "Sem mínimo"}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
