import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { linkStillValid } from "@/lib/access";
import { startSession, verifyToken } from "@/lib/session";

/** Entrar por link: o organizador manda o link e o jogador entra com um toque. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const payload = await verifyToken<{ login?: number; sv?: number; iat?: number }>(url.searchParams.get("t") ?? undefined);
  if (payload?.login) {
    const db = await getDb();
    const [p] = await db.select().from(schema.players).where(eq(schema.players.id, payload.login));
    if (p && p.active && (payload.sv ?? 0) === p.sessionVersion && (await linkStillValid(p.id, payload.iat ?? 0))) {
      await startSession(p.id, true);
      return NextResponse.redirect(new URL("/minha-conta/acesso", url));
    }
  }
  return NextResponse.redirect(new URL("/entrar?erro=link", url));
}
