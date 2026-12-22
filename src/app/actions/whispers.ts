"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import type { ActionState } from "./state";

/** Começa uma conversa nos Sussurros. Com uma pessoa, reaproveita a conversa que já existir. */
export async function startWhisper(formData: FormData) {
  const me = await requirePlayer();
  const ids = [...new Set(formData.getAll("players").map(Number).filter((n) => Number.isInteger(n) && n > 0 && n !== me.id))].slice(0, 30);
  if (!ids.length) redirect("/sussurros?erro=ninguem");
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  const db = await getDb();
  const valid = await db.select({ id: schema.players.id }).from(schema.players).where(and(inArray(schema.players.id, ids), eq(schema.players.active, true)));
  if (!valid.length) redirect("/sussurros?erro=ninguem");
  const members = [me.id, ...valid.map((v) => v.id)];
  if (members.length === 2 && !name) {
    // Conversa a dois já existente?
    const mine = await db.select({ threadId: schema.chatMembers.threadId }).from(schema.chatMembers).where(eq(schema.chatMembers.playerId, me.id));
    if (mine.length) {
      const all = await db.select().from(schema.chatMembers).where(inArray(schema.chatMembers.threadId, mine.map((m) => m.threadId)));
      const threads = await db.select().from(schema.chatThreads).where(inArray(schema.chatThreads.id, mine.map((m) => m.threadId)));
      const same = threads.find((t) => !t.name && all.filter((m) => m.threadId === t.id).length === 2 && all.some((m) => m.threadId === t.id && m.playerId === members[1]));
      if (same) redirect(`/sussurros/${same.id}`);
    }
  }
  const [thread] = await db.insert(schema.chatThreads).values({ name: members.length > 2 ? name || "Grupo" : name, createdBy: me.id }).returning({ id: schema.chatThreads.id });
  await db.insert(schema.chatMembers).values(members.map((playerId) => ({ threadId: thread.id, playerId, lastReadAt: playerId === me.id ? new Date() : null })));
  redirect(`/sussurros/${thread.id}`);
}

/** Manda uma mensagem numa conversa da qual o jogador participa. */
export async function sendWhisper(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requirePlayer();
  const threadId = Number(formData.get("threadId"));
  const body = String(formData.get("body") ?? "").trim().slice(0, 2000);
  if (!body) return {};
  const db = await getDb();
  const [member] = await db.select().from(schema.chatMembers).where(and(eq(schema.chatMembers.threadId, threadId), eq(schema.chatMembers.playerId, me.id)));
  if (!member) return { error: "Você não está nesta conversa." };
  const now = new Date();
  await db.insert(schema.chatMessages).values({ threadId, playerId: me.id, body, createdAt: now });
  await db.update(schema.chatThreads).set({ lastMessageAt: now }).where(eq(schema.chatThreads.id, threadId));
  await db.update(schema.chatMembers).set({ lastReadAt: now }).where(and(eq(schema.chatMembers.threadId, threadId), eq(schema.chatMembers.playerId, me.id)));
  revalidatePath(`/sussurros/${threadId}`);
  revalidatePath("/sussurros");
  return { message: "ok" };
}

/** Sai de uma conversa (ela some da lista; as mensagens continuam para os outros). */
export async function leaveWhisper(formData: FormData) {
  const me = await requirePlayer();
  const threadId = Number(formData.get("threadId"));
  const db = await getDb();
  await db.delete(schema.chatMembers).where(and(eq(schema.chatMembers.threadId, threadId), eq(schema.chatMembers.playerId, me.id)));
  redirect("/sussurros");
}
