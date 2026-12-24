import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { photoResponse } from "@/lib/photoStore";

/** Foto do jogador. A URL leva ?v=<versão>, então pode ficar em cache por muito tempo. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [photo] = await db.select().from(schema.playerPhotos).where(eq(schema.playerPhotos.playerId, id));
  return photoResponse(photo, "public, max-age=31536000, immutable");
}
