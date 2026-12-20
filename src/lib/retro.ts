// Retrospectiva da temporada: liberada para todos a partir de 1º de dezembro do ano.

import { todayIso } from "./dates";

export const isRetroOpen = (year: string, today = todayIso()) => today >= `${year}-12-01`;
export const isDecember = (today = todayIso()) => today.slice(5, 7) === "12";
