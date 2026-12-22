/** Primeira temporada que conta para valer: retrospectiva e conquistas do ano. */
export const FIRST_SEASON = 2027;

/**
 * Temporada de teste (off season). Tem placar próprio e entra em "Todos os tempos",
 * mas não soma na temporada seguinte nem abre retrospectiva.
 */
export const TEST_SEASON = 2026;

export const isTestSeason = (year: string | number) => Number(year) === TEST_SEASON;
export const seasonLabel = (year: string | number) => (isTestSeason(year) ? `Temporada ${year} (off season de teste)` : `Temporada ${year}`);
