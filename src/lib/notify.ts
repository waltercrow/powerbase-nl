import "server-only";
import { and, eq, like, or } from "drizzle-orm";
import { after } from "next/server";
import { shortDate } from "@/lib/dates";
import { getDb, schema } from "@/db";
import { sendPush } from "@/lib/push";

/** Cria um aviso no sininho de cada jogador da lista. */
export async function notify(playerIds: number[], text: string, href = "") {
  const ids = [...new Set(playerIds)];
  if (!ids.length) return;
  const db = await getDb();
  await db.insert(schema.notifications).values(ids.map((playerId) => ({ playerId, text, href })));
  // O aviso no celular sai depois da resposta: servidor de push lento não pode segurar a tela de quem abriu a mesa.
  after(() => sendPush(ids, text, href));
}

export async function notifyOrganizers(text: string, href = "") {
  const db = await getDb();
  const orgs = await db
    .select({ id: schema.players.id })
    .from(schema.players)
    .where(and(eq(schema.players.isOrganizer, true), eq(schema.players.active, true)));
  await notify(orgs.map((o) => o.id), text, href);
}

export async function notifyAllActive(text: string, href = "") {
  const db = await getDb();
  const all = await db.select({ id: schema.players.id }).from(schema.players).where(eq(schema.players.active, true));
  await notify(all.map((p) => p.id), text, href);
}

/**
 * Apaga, para todo mundo, os avisos ligados a um dia de jogo que foi apagado (por exemplo, um dia de teste):
 * os que levam para as mesas ou para a página do dia e os que citam a data do dia.
 */
export async function clearDayNotifications(gameDayId: number, date: string) {
  const db = await getDb();
  const d = shortDate(date);
  const n = schema.notifications;
  await db.delete(n).where(or(like(n.href, `/mesa/${gameDayId}/%`), eq(n.href, `/organizador/dias/${gameDayId}`), eq(n.href, `/torneios/${gameDayId}`), eq(n.href, `/meus-jogos?lembrete=${date}`)));
  // Os avisos que só citam a data ficam se ainda houver outro dia de jogo nessa data.
  const others = await db.select({ id: schema.gameDays.id }).from(schema.gameDays).where(eq(schema.gameDays.date, date));
  if (others.some((o) => o.id !== gameDayId)) return;
  await db
    .delete(n)
    .where(
      or(
        like(n.text, `A mesa % de ${d} foi validada%`),
        eq(n.text, `Informe o deck que você jogou em ${d}.`),
        like(n.text, `Os resultados de ${d} %`),
        like(n.text, `%ª partida de ${d}:%`),
        like(n.text, `% o dia de jogo de ${d} foi criado.`),
      ),
    );
}
