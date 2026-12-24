"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { requirePlayer } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { storePhoto } from "@/lib/photoStore";
import { FORUM_CATEGORIES } from "@/lib/community";
import type { ActionState } from "./state";

const MAX_IMAGE = 900_000;

/** Guarda uma imagem (JPEG já reduzido no navegador) e devolve o id. */
export async function uploadImage(base64: string, width: number, height: number): Promise<{ id?: number; error?: string }> {
  const me = await requirePlayer();
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length < 100 || bytes.length > MAX_IMAGE) return { error: "Imagem inválida ou grande demais." };
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return { error: "Formato de imagem não reconhecido." };
  const db = await getDb();
  const [row] = await db
    .insert(schema.uploads)
    .values({ playerId: me.id, ...(await storePhoto(bytes, "imagens")), width: Math.round(width) || 0, height: Math.round(height) || 0 })
    .returning({ id: schema.uploads.id });
  return { id: row.id };
}

async function ownImages(ids: number[], playerId: number) {
  if (!ids.length) return [];
  const db = await getDb();
  const rows = await db.select({ id: schema.uploads.id }).from(schema.uploads).where(and(inArray(schema.uploads.id, ids), eq(schema.uploads.playerId, playerId)));
  return ids.filter((id) => rows.some((r) => r.id === id)).slice(0, 4);
}

/** Novo post no Elysium (mural), tópico ou resposta no Conclave (fórum). */
export async function createPost(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requirePlayer();
  const kind = formData.get("kind") === "forum" ? "forum" : "mural";
  const parentId = Number(formData.get("parentId")) || null;
  const body = String(formData.get("body") ?? "").trim().slice(0, 5000);
  const title = String(formData.get("title") ?? "").trim().slice(0, 140);
  const category = FORUM_CATEGORIES.some((c) => c.key === formData.get("category")) ? String(formData.get("category")) : "";
  const images = await ownImages(
    String(formData.get("images") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0),
    me.id,
  );
  if (!body && !images.length) return { error: "Escreva alguma coisa." };
  const db = await getDb();
  let parent: typeof schema.posts.$inferSelect | undefined;
  if (parentId) {
    [parent] = await db.select().from(schema.posts).where(eq(schema.posts.id, parentId));
    if (!parent || parent.parentId) return { error: "Post não encontrado." };
  } else if (kind === "forum" && (!title || !category)) {
    return { error: "Dê um título e escolha a categoria." };
  }
  const [row] = await db
    .insert(schema.posts)
    .values({ kind: parent?.kind ?? kind, category: parent?.category ?? category, parentId, playerId: me.id, title: parent ? "" : title, body, images })
    .returning({ id: schema.posts.id });
  if (parent && parent.playerId !== me.id) {
    const where = parent.kind === "forum" ? `/conclave/${parent.id}` : `/elysium#post-${parent.id}`;
    await notify([parent.playerId], `${me.name.split(" ")[0]} respondeu ${parent.kind === "forum" ? `o seu tópico "${parent.title}"` : "o seu recado no Elysium"}.`, where);
  }
  revalidatePath("/elysium");
  revalidatePath("/conclave");
  if (parent?.kind === "forum") revalidatePath(`/conclave/${parent.id}`);
  if (!parent && kind === "forum") redirect(`/conclave/${row.id}`);
  return { message: parent ? "Resposta publicada." : "Publicado." };
}

/** Apaga um post: o autor apaga o seu; o organizador apaga qualquer um. */
export async function deletePost(formData: FormData) {
  const me = await requirePlayer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [post] = await db.select().from(schema.posts).where(eq(schema.posts.id, id));
  if (!post || (post.playerId !== me.id && !me.isOrganizer)) return;
  await db.delete(schema.posts).where(eq(schema.posts.parentId, id));
  await db.delete(schema.posts).where(eq(schema.posts.id, id));
  if (post.playerId !== me.id) await logAction(me.id, "comunidade.apagar", `apagou um post de outra pessoa no ${post.kind === "forum" ? "Conclave" : "Elysium"}`);
  revalidatePath("/elysium");
  revalidatePath("/conclave");
  if (post.kind === "forum" && !post.parentId) redirect("/conclave");
  if (post.parentId) revalidatePath(`/conclave/${post.parentId}`);
}

/** O organizador fixa (ou solta) um recado do Elysium como combinado do grupo. */
export async function togglePin(formData: FormData) {
  const me = await requirePlayer();
  if (!me.isOrganizer) return;
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [post] = await db.select().from(schema.posts).where(eq(schema.posts.id, id));
  if (!post) return;
  await db.update(schema.posts).set({ pinned: !post.pinned }).where(eq(schema.posts.id, id));
  revalidatePath("/elysium");
  revalidatePath("/conclave");
}

/** Voto no Conclave: +1, -1 ou tirar o voto (mandando o mesmo de novo). */
export async function votePost(formData: FormData) {
  const me = await requirePlayer();
  const id = Number(formData.get("id"));
  const value = Number(formData.get("value")) > 0 ? 1 : -1;
  const db = await getDb();
  const where = and(eq(schema.postVotes.postId, id), eq(schema.postVotes.playerId, me.id));
  const [mine] = await db.select().from(schema.postVotes).where(where);
  if (mine?.value === value) await db.delete(schema.postVotes).where(where);
  else if (mine) await db.update(schema.postVotes).set({ value }).where(where);
  else await db.insert(schema.postVotes).values({ postId: id, playerId: me.id, value });
  const [post] = await db.select({ parentId: schema.posts.parentId }).from(schema.posts).where(eq(schema.posts.id, id));
  revalidatePath("/conclave");
  revalidatePath(`/conclave/${post?.parentId ?? id}`);
}
