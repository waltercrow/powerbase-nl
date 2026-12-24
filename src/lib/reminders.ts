import "server-only";
import { and, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { shortDate } from "./dates";
import { notify } from "./notify";

/** Dias para trás em que o lembrete do deck ainda vale, para resultados lançados com atraso. */
const DECK_DAYS = 3;

const daysBefore = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/** Quem já recebeu cada aviso, para a rotina poder rodar de novo sem repetir. */
async function alreadySent(hrefs: string[]) {
  if (!hrefs.length) return new Set<string>();
  const n = schema.notifications;
  const rows = await (await getDb()).select({ playerId: n.playerId, href: n.href }).from(n).where(inArray(n.href, hrefs));
  return new Set(rows.map((r) => `${r.playerId} ${r.href}`));
}

/** No dia de jogo, avisa quem leva qual carta para quem. */
export async function remindCards(today: string) {
  const db = await getDb();
  const rows = await db
    .select({
      dayId: schema.gameDays.id,
      giver: schema.cardOffers.playerId,
      count: schema.cardOffers.count,
      receiver: schema.cardRequests.playerId,
      cardName: schema.cardRequests.cardName,
      wants: schema.cardOffers.wants,
    })
    .from(schema.cardOffers)
    .innerJoin(schema.cardRequests, eq(schema.cardRequests.id, schema.cardOffers.requestId))
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.cardOffers.gameDayId))
    .where(eq(schema.gameDays.date, today));
  if (!rows.length) return 0;
  const href = (dayId: number) => `/market-square?aba=meus&dia=${dayId}`;
  const sent = await alreadySent([...new Set(rows.map((r) => href(r.dayId)))]);
  const names = new Map((await db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players)).map((p) => [p.id, p.name.split(" ")[0]]));
  let count = 0;
  const send = async (playerId: number, text: string, to: string) => {
    if (sent.has(`${playerId} ${to}`)) return;
    await notify([playerId], text, to);
    count++;
  };
  for (const r of rows) {
    const what = `${r.count} ${r.cardName}`;
    await send(r.giver, `Hoje é dia de jogo: leve ${what} para ${names.get(r.receiver)}${r.wants ? ` (você pediu ${r.wants} em troca)` : ""}.`, href(r.dayId));
    await send(r.receiver, `Hoje é dia de jogo: ${names.get(r.giver)} leva ${what} para você${r.wants ? ` e quer ${r.wants} em troca` : ""}.`, href(r.dayId));
  }
  return count;
}

/** Depois do jogo, pergunta o deck a quem jogou e ainda não informou. Uma vez por dia de jogo. */
export async function remindDecks(today: string) {
  const db = await getDb();
  const rows = await db
    .selectDistinct({ playerId: schema.results.playerId, date: schema.gameDays.date })
    .from(schema.results)
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.results.gameDayId))
    .innerJoin(schema.players, eq(schema.players.id, schema.results.playerId))
    .where(and(eq(schema.players.active, true), gte(schema.gameDays.date, daysBefore(today, DECK_DAYS)), lt(schema.gameDays.date, today), isNull(schema.results.deckVersionId)));
  const href = (date: string) => `/meus-jogos?lembrete=${date}`;
  const sent = await alreadySent([...new Set(rows.map((r) => href(r.date)))]);
  const due = rows.filter((r) => !sent.has(`${r.playerId} ${href(r.date)}`));
  for (const r of due) {
    const when = r.date === daysBefore(today, 1) ? "ontem" : `em ${shortDate(r.date)}`;
    await notify([r.playerId], `Com que deck você caçou ${when}? Informe em Meus jogos para entrar nas estatísticas.`, href(r.date));
  }
  return due.length;
}
