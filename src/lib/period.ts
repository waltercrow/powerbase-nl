import { TEST_SEASON, seasonLabel } from "./season";

// Períodos da leaderboard: ano ("2027"), mês ("2027-07") ou tudo ("tudo").

export type Period = { key: string; label: string; from: string | null; to: string | null };

const MONTHS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function parsePeriod(raw: string | undefined | null, today = new Date()): Period {
  const value = (raw ?? "").trim();
  if (value === "tudo") return { key: "tudo", label: "Todos os tempos", from: null, to: null };

  const month = /^(\d{4})-(\d{2})$/.exec(value);
  if (month) {
    const y = Number(month[1]);
    const m = Number(month[2]);
    if (m >= 1 && m <= 12) {
      const mm = String(m).padStart(2, "0");
      return {
        key: value,
        label: `${MONTHS[m - 1]} de ${y}`,
        from: `${y}-${mm}-01`,
        to: `${y}-${mm}-${String(lastDayOfMonth(y, m)).padStart(2, "0")}`,
      };
    }
  }

  const year = /^(\d{4})$/.exec(value);
  const y = year ? Number(year[1]) : Math.max(today.getFullYear(), TEST_SEASON);
  return { key: String(y), label: seasonLabel(y), from: `${y}-01-01`, to: `${y}-12-31` };
}

export function inPeriod(date: string, period: Period): boolean {
  if (period.from && date < period.from) return false;
  if (period.to && date > period.to) return false;
  return true;
}
