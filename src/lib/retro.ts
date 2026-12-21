// Retrospectiva da temporada: liberada para todos na segunda quinzena de dezembro (a partir do dia 16).
// Antes disso, só o organizador vê, como prévia.

import { todayIso } from "./dates";
import { FIRST_SEASON } from "./season";

export const RETRO_OPEN_DAY = 16;

export const isRetroOpen = (year: string, today = todayIso()) => Number(year) >= FIRST_SEASON && today >= `${year}-12-${RETRO_OPEN_DAY}`;
/** Se a retrospectiva do ano corrente já está aberta para todos (aparece no menu). */
export const isRetroSeason = (today = todayIso()) => isRetroOpen(today.slice(0, 4), today);
