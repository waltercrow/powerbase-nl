"use server";

import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Liga o Chamado neste aparelho. */
export async function savePushSubscription(sub: Sub): Promise<{ ok: boolean }> {
  const me = await requirePlayer();
  if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) return { ok: false };
  const db = await getDb();
  await db
    .insert(schema.pushSubscriptions)
    .values({ endpoint: sub.endpoint, playerId: me.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { playerId: me.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
  return { ok: true };
}

/** Desliga o Chamado neste aparelho. */
export async function removePushSubscription(endpoint: string): Promise<{ ok: boolean }> {
  const me = await requirePlayer();
  const db = await getDb();
  await db.delete(schema.pushSubscriptions).where(and(eq(schema.pushSubscriptions.endpoint, endpoint), eq(schema.pushSubscriptions.playerId, me.id)));
  return { ok: true };
}
