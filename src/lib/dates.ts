// Datas no fuso do playgroup.

export const TIMEZONE = "America/Sao_Paulo";
export const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Hoje no fuso do playgroup, AAAA-MM-DD. */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(now);
}

/** Data da noite de jogo: mesa aberta depois da meia-noite, até as 6h, ainda é do dia anterior. */
export function nightIso(now = new Date()): string {
  return todayIso(new Date(now.getTime() - 6 * 3600_000));
}

export const capitalize = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
export const shortDate = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`;
export const longDate = (d: string) => `${Number(d.slice(8, 10))} de ${MONTHS[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`;

/** Dia da semana (0 = domingo) de uma data AAAA-MM-DD. */
export function weekday(d: string): number {
  return new Date(`${d}T12:00:00Z`).getUTCDay();
}
