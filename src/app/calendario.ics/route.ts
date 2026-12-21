import { gte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { buildIcs } from "@/lib/calendar";
import { todayIso } from "@/lib/dates";

/** Calendário assinável com os dias de jogo (dos últimos 60 dias em diante). */
export async function GET(req: Request) {
  const since = todayIso(new Date(Date.now() - 60 * 86400_000));
  const db = await getDb();
  const days = await db.select().from(schema.gameDays).where(gte(schema.gameDays.date, since));
  const host = req.headers.get("x-forwarded-host") ?? new URL(req.url).host;
  return new Response(buildIcs(days, host), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "public, max-age=900", "Content-Disposition": 'inline; filename="powerbase-nl.ics"' },
  });
}
