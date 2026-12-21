import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

/**
 * Lembrete do dia de jogo: no dia, o sininho avisa quem leva qual carta para quem.
 * Os avisos são criados na primeira página que o jogador abre no dia, uma vez só.
 */
export async function ensureGameDayReminders(playerId: number, today: string) {
  const db = await getDb();
  const [day] = await db.select({ id: schema.gameDays.id }).from(schema.gameDays).where(eq(schema.gameDays.date, today)).limit(1);
  if (!day) return;
  const rows = await db
    .select({
      giver: schema.cardOffers.playerId,
      count: schema.cardOffers.count,
      receiver: schema.cardRequests.playerId,
      cardName: schema.cardRequests.cardName,
      wants: schema.cardOffers.wants,
      offer: schema.cardRequests.offer,
    })
    .from(schema.cardOffers)
    .innerJoin(schema.cardRequests, eq(schema.cardRequests.id, schema.cardOffers.requestId))
    .where(eq(schema.cardOffers.gameDayId, day.id));
  const mine = rows.filter((r) => r.giver === playerId || r.receiver === playerId);
  if (!mine.length) return;
  const href = `/market-square?aba=meus&dia=${day.id}`;
  const already = await db
    .select({ id: schema.notifications.id })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.playerId, playerId), eq(schema.notifications.href, href)))
    .limit(1);
  if (already.length) return;
  const names = new Map(
    (await db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players)).map((p) => [p.id, p.name.split(" ")[0]]),
  );
  const texts = mine.map((r) =>
    r.giver === playerId
      ? `Hoje é dia de jogo: leve ${r.count} ${r.cardName} para ${names.get(r.receiver)}${r.wants ? ` (você pediu ${r.wants} em troca)` : ""}.`
      : `Hoje é dia de jogo: ${names.get(r.giver)} leva ${r.count} ${r.cardName} para você${r.wants ? ` e quer ${r.wants} em troca` : ""}.`,
  );
  await db.insert(schema.notifications).values(texts.map((text) => ({ playerId, text, href })));
}
