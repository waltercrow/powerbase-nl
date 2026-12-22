import "server-only";
import { revalidatePath } from "next/cache";
import { and, eq, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { todayIso } from "@/lib/dates";
import { clearDayNotifications } from "@/lib/notify";

/**
 * Apaga um dia de jogo de tudo: mesas, resultados (placar), conquistas ligadas ao dia,
 * avisos do sininho e, se a data já passou e não há outro dia nela, as marcações de presença do calendário.
 */
export async function purgeGameDay(gameDayId: number) {
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day) return null;
  await db.delete(schema.playerAwards).where(eq(schema.playerAwards.gameDayId, gameDayId));
  await db.delete(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  await clearDayNotifications(gameDayId, day.date);
  const others = await db.select({ id: schema.gameDays.id }).from(schema.gameDays).where(eq(schema.gameDays.date, day.date));
  if (!others.length) {
    await db.delete(schema.notifications).where(eq(schema.notifications.href, `/calendario?dia=${day.date}`));
    await db.delete(schema.availability).where(and(eq(schema.availability.date, day.date), lte(schema.availability.date, todayIso())));
  }
  revalidatePath("/", "layout");
  return day;
}
