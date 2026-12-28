import "server-only";
import { eq, inArray } from "drizzle-orm";
import { sendNotification, setVapidDetails } from "web-push";
import { getDb, schema } from "@/db";

/** Chave pública do Chamado, ou null quando o site ainda não tem as chaves configuradas na Vercel. */
export function pushPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY : null;
}

let configured = false;
function setup(): boolean {
  const pub = pushPublicKey();
  if (!pub) return false;
  if (!configured) {
    setVapidDetails(process.env.VAPID_SUBJECT || "https://powerbase-nl.vercel.app", pub, process.env.VAPID_PRIVATE_KEY!);
    configured = true;
  }
  return true;
}

/** Manda o aviso para os celulares dos jogadores que ligaram o Chamado. Nunca derruba quem chamou. */
export async function sendPush(playerIds: number[], text: string, href: string) {
  if (!playerIds.length || !setup()) return;
  try {
    const db = await getDb();
    const subs = await db.select().from(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.playerId, playerIds));
    const payload = JSON.stringify({ title: "Powerbase NL", body: text, url: href || "/" });
    await Promise.all(
      subs.map(async (s) => {
        try {
          await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, timeout: 8_000 });
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          // Aparelho que desligou ou trocou de navegador: some da lista.
          if (code === 404 || code === 410) await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, s.endpoint));
        }
      }),
    );
  } catch {
    // Aviso no celular é um extra: o sininho já foi gravado.
  }
}
