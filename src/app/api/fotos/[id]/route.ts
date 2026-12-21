import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

/** Foto do jogador. A URL leva ?v=<versão>, então pode ficar em cache por muito tempo. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [photo] = await db.select().from(schema.playerPhotos).where(eq(schema.playerPhotos.playerId, id));
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(photo.data, "base64"), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
