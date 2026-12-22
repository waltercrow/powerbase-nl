import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { currentPlayer } from "@/lib/session";

/** Imagem enviada na comunidade. Só para quem está logado. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentPlayer())) return new Response("Entre no site.", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [img] = await db.select().from(schema.uploads).where(eq(schema.uploads.id, id));
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(img.data, "base64"), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" },
  });
}
