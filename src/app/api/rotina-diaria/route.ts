import { todayIso } from "@/lib/dates";
import { SENTRY_DSN } from "@/lib/errorReport";
import { purgeExpiredDeletions } from "@/lib/deletion";
import { movePhotosToBlob } from "@/lib/photoStore";
import { remindCards, remindDecks } from "@/lib/reminders";

export const dynamic = "force-dynamic";

/**
 * Rotina que a Vercel chama uma vez por dia, por volta das 8h (vercel.json).
 * Pode rodar de novo sem repetir nada, então não depende de segredo; com CRON_SECRET definido, só a Vercel consegue chamar.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Não autorizado", { status: 401 });
  const today = todayIso();
  const jobs = { cartas: () => remindCards(today), decks: () => remindDecks(today), contas: () => purgeExpiredDeletions(), fotos: () => movePhotosToBlob() };
  const done: Record<string, number | string> = {};
  let failed = false;
  // Uma tarefa com erro não impede as outras, mas a chamada termina em erro para aparecer no painel da Vercel.
  for (const [name, job] of Object.entries(jobs)) {
    try {
      done[name] = await job();
    } catch (e) {
      failed = true;
      done[name] = "erro";
      console.error(`Rotina diária, ${name}:`, e);
      if (SENTRY_DSN) {
        const Sentry = await import("@sentry/nextjs");
        Sentry.captureException(e, { tags: { rotina: name } });
        await Sentry.flush(2000);
      }
    }
  }
  return Response.json({ ok: !failed, ...done }, { status: failed ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}
