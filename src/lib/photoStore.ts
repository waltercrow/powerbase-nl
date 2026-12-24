import "server-only";
import { randomUUID } from "node:crypto";
import { del, get, put } from "@vercel/blob";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";

/** Onde a foto está: no Vercel Blob (blobPath) ou, sem o Blob ligado, em base64 no próprio banco (data). */
export type StoredPhoto = { data: string; blobPath: string | null };

/** A Vercel preenche estas variáveis sozinha quando o Blob é ligado ao projeto. */
export const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

/** Guarda um JPEG. Se o Blob falhar, a foto fica no banco e a rotina diária tenta de novo. */
export async function storePhoto(bytes: Buffer, folder: "fotos" | "imagens"): Promise<StoredPhoto> {
  if (blobEnabled()) {
    try {
      const blob = await put(`${folder}/${randomUUID()}.jpg`, bytes, { access: "private", contentType: "image/jpeg", abortSignal: AbortSignal.timeout(10_000) });
      return { data: "", blobPath: blob.pathname };
    } catch (e) {
      console.error("Vercel Blob, guardar foto:", e);
    }
  }
  return { data: bytes.toString("base64"), blobPath: null };
}

/** Resposta com a foto, ou 404. O arquivo é privado: só sai passando pelas regras de acesso do site. */
export async function photoResponse(photo: StoredPhoto | undefined, cacheControl: string) {
  const headers = { "Content-Type": "image/jpeg", "Cache-Control": cacheControl };
  if (photo?.blobPath) {
    const file = await get(photo.blobPath, { access: "private" });
    if (file?.stream) return new Response(file.stream, { headers });
  } else if (photo?.data) {
    return new Response(Buffer.from(photo.data, "base64"), { headers });
  }
  return new Response("Not found", { status: 404 });
}

/** Apaga os arquivos do Blob. Uma falha não impede a exclusão no banco. */
export async function dropPhotos(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => Boolean(p));
  if (!list.length || !blobEnabled()) return;
  await del(list).catch((e) => console.error("Vercel Blob, apagar foto:", e));
}

const MOVE_PER_RUN = 50;

/** Passa para o Blob as fotos que ainda estão no banco. Só tira do banco depois de conferir a cópia. */
export async function movePhotosToBlob() {
  if (!blobEnabled()) return "Blob desligado";
  const db = await getDb();
  let moved = 0;
  const copy = async (data: string, folder: "fotos" | "imagens") => {
    const bytes = Buffer.from(data, "base64");
    const stored = await storePhoto(bytes, folder);
    if (!stored.blobPath) throw new Error("O Blob não aceitou a foto. Confira se ele é privado e está ligado ao projeto.");
    const back = await get(stored.blobPath, { access: "private", useCache: false });
    const same = back?.stream && Buffer.from(await new Response(back.stream).arrayBuffer()).equals(bytes);
    if (same) return stored;
    await dropPhotos([stored.blobPath]);
    throw new Error("A cópia no Blob saiu diferente da foto.");
  };
  for (const u of await db.select().from(schema.uploads).where(isNull(schema.uploads.blobPath)).limit(MOVE_PER_RUN)) {
    const stored = await copy(u.data, "imagens");
    await db.update(schema.uploads).set(stored).where(eq(schema.uploads.id, u.id));
    moved++;
  }
  for (const p of await db.select().from(schema.playerPhotos).where(isNull(schema.playerPhotos.blobPath)).limit(MOVE_PER_RUN)) {
    const stored = await copy(p.data, "fotos");
    // Se a pessoa trocou de foto neste meio-tempo, a nova fica e a cópia sai.
    const done = await db
      .update(schema.playerPhotos)
      .set(stored)
      .where(and(eq(schema.playerPhotos.playerId, p.playerId), eq(schema.playerPhotos.updatedAt, p.updatedAt)))
      .returning({ id: schema.playerPhotos.playerId });
    if (done.length) moved++;
    else await dropPhotos([stored.blobPath]);
  }
  // Sem foto para passar, confere com um arquivo mínimo, para uma falha do Blob aparecer antes de alguém notar.
  if (!moved) await dropPhotos([(await copy(Buffer.from("teste").toString("base64"), "imagens")).blobPath]);
  return moved;
}
