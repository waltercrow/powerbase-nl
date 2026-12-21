import { and, eq, gte, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { buildIcs } from "@/lib/calendar";
import { todayIso } from "@/lib/dates";
import { verifyToken } from "@/lib/session";

/** Calendário pessoal: só os dias de jogo em que o jogador marcou que vai. O link leva um token assinado. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("t") ?? undefined;
  const payload = await verifyToken<{ cal?: number }>(token);
  if (!payload?.cal) return new Response("Link inválido.", { status: 404 });
  const since = todayIso(new Date(Date.now() - 60 * 86400_000));
  const db = await getDb();
  const marked = await db
    .select({ date: schema.availability.date })
    .from(schema.availability)
    .where(and(eq(schema.availability.playerId, payload.cal), gte(schema.availability.date, since)));
  const dates = marked.map((m) => m.date);
  const days = dates.length ? await db.select().from(schema.gameDays).where(inArray(schema.gameDays.date, dates)) : [];
  const host = req.headers.get("x-forwarded-host") ?? new URL(req.url).host;
  return new Response(buildIcs(days, host), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900", "Content-Disposition": 'inline; filename="meus-jogos.ics"' },
  });
}
