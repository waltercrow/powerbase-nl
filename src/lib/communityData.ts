import "server-only";
import { and, desc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { PostData } from "@/components/community/Post";
import { photoVersions } from "@/lib/queries";

type Row = typeof schema.posts.$inferSelect;

/** Junta autor, foto, votos e número de respostas aos posts. */
export async function decorate(rows: Row[], meId: number): Promise<(PostData & { category: string; parentId: number | null })[]> {
  if (!rows.length) return [];
  const db = await getDb();
  const ids = rows.map((r) => r.id);
  const [players, votes, replies] = await Promise.all([
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players),
    db.select().from(schema.postVotes).where(inArray(schema.postVotes.postId, ids)),
    db
      .select({ parentId: schema.posts.parentId, n: sql<number>`count(*)::int` })
      .from(schema.posts)
      .where(inArray(schema.posts.parentId, ids))
      .groupBy(schema.posts.parentId),
  ]);
  const names = new Map(players.map((p) => [p.id, p.name]));
  const photos = await photoVersions([...new Set(rows.map((r) => r.playerId))]);
  return rows.map((r) => ({
    id: r.id,
    playerId: r.playerId,
    name: names.get(r.playerId) ?? "?",
    photo: photos.get(r.playerId),
    title: r.title,
    body: r.body,
    images: r.images,
    pinned: r.pinned,
    createdAt: r.createdAt,
    category: r.category,
    parentId: r.parentId,
    score: votes.filter((v) => v.postId === r.id).reduce((n, v) => n + v.value, 0),
    myVote: votes.find((v) => v.postId === r.id && v.playerId === meId)?.value ?? 0,
    replies: replies.find((x) => x.parentId === r.id)?.n ?? 0,
  }));
}

export async function postsOf(kind: "mural" | "forum", opts: { parentId?: number | null; category?: string; limit?: number } = {}) {
  const db = await getDb();
  const conds = [eq(schema.posts.kind, kind)];
  if (opts.parentId != null) conds.push(eq(schema.posts.parentId, opts.parentId));
  else conds.push(isNull(schema.posts.parentId));
  if (opts.category) conds.push(eq(schema.posts.category, opts.category));
  return db.select().from(schema.posts).where(and(...conds)).orderBy(desc(schema.posts.createdAt)).limit(opts.limit ?? 200);
}

export async function repliesOf(parentIds: number[]) {
  if (!parentIds.length) return [];
  const db = await getDb();
  return db.select().from(schema.posts).where(inArray(schema.posts.parentId, parentIds)).orderBy(schema.posts.createdAt);
}

/** Quantas conversas dos Sussurros têm mensagem nova para o jogador. */
export async function unreadWhispers(playerId: number): Promise<number> {
  const db = await getDb();
  const rows = await db
    .select({ threadId: schema.chatMembers.threadId })
    .from(schema.chatMembers)
    .innerJoin(schema.chatMessages, eq(schema.chatMessages.threadId, schema.chatMembers.threadId))
    .where(
      and(
        eq(schema.chatMembers.playerId, playerId),
        ne(schema.chatMessages.playerId, playerId),
        or(isNull(schema.chatMembers.lastReadAt), gt(schema.chatMessages.createdAt, schema.chatMembers.lastReadAt)),
      ),
    )
    .groupBy(schema.chatMembers.threadId);
  return rows.length;
}
