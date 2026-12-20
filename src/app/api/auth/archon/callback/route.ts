import { NextResponse, type NextRequest } from "next/server";
import { eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { appUrl, archonConfig } from "@/lib/env";
import { startSession, verifyToken } from "@/lib/session";

type UserInfo = { sub: string; vekn_id?: string | null };

function fail(code: string) {
  const res = NextResponse.redirect(`${appUrl()}/entrar?erro=${code}`);
  res.cookies.delete({ name: "pb_oauth", path: "/api/auth/archon" });
  return res;
}

// Volta do Archon: troca o code por token, lê o VEKN ID e abre a sessão do jogador já cadastrado.
export async function GET(req: NextRequest) {
  const cfg = archonConfig();
  if (!cfg) return fail("falha-archon");

  const params = req.nextUrl.searchParams;
  if (params.get("error")) return fail("negado");
  const saved = await verifyToken<{ verifier: string; state: string }>(req.cookies.get("pb_oauth")?.value);
  const code = params.get("code");
  if (!saved || !code || params.get("state") !== saved.state) return fail("estado-invalido");

  const tokenRes = await fetch(`${cfg.baseUrl}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code,
      redirect_uri: cfg.redirectUri,
      code_verifier: saved.verifier,
    }),
  });
  if (!tokenRes.ok) return fail("falha-archon");
  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  if (!access_token) return fail("falha-archon");

  const infoRes = await fetch(`${cfg.baseUrl}/oauth/userinfo`, { headers: { Authorization: `Bearer ${access_token}` } });
  if (!infoRes.ok) return fail("falha-archon");
  const info = (await infoRes.json()) as UserInfo;

  const db = await getDb();
  const matches = [eq(schema.players.archonUid, info.sub)];
  if (info.vekn_id) matches.push(eq(schema.players.veknId, String(info.vekn_id)));
  const [player] = await db.select().from(schema.players).where(or(...matches));
  if (!player || !player.active) return fail("nao-cadastrado");

  if (player.archonUid !== info.sub) {
    await db.update(schema.players).set({ archonUid: info.sub }).where(eq(schema.players.id, player.id));
  }
  await startSession(player.id);
  const res = NextResponse.redirect(`${appUrl()}/meus-jogos`);
  res.cookies.delete({ name: "pb_oauth", path: "/api/auth/archon" });
  return res;
}
