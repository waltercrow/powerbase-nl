import { NextResponse, type NextRequest } from "next/server";
import { and, eq, ne, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { appUrl, archonConfig } from "@/lib/env";
import { currentPlayer, startSession, verifyToken } from "@/lib/session";

type UserInfo = { sub: string; vekn_id?: string | null };

function linkResult(code: string) {
  const res = NextResponse.redirect(`${appUrl()}/minha-conta?vekn=${code}#vekn`);
  res.cookies.delete({ name: "pb_oauth", path: "/api/auth/archon" });
  return res;
}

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
  if (params.get("error")) {
    const pending = await verifyToken<{ link?: number }>(req.cookies.get("pb_oauth")?.value);
    return pending?.link != null ? linkResult("cancelado") : fail("negado");
  }
  const saved = await verifyToken<{ verifier: string; state: string; link?: number }>(req.cookies.get("pb_oauth")?.value);
  const code = params.get("code");
  const linking = saved?.link != null;
  if (!saved || !code || params.get("state") !== saved.state) return linking ? linkResult("falhou") : fail("estado-invalido");

  const bad = (c: string) => (linking ? linkResult("falhou") : fail(c));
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
  if (!tokenRes.ok) return bad("falha-archon");
  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  if (!access_token) return bad("falha-archon");

  const infoRes = await fetch(`${cfg.baseUrl}/oauth/userinfo`, { headers: { Authorization: `Bearer ${access_token}` } });
  if (!infoRes.ok) return bad("falha-archon");
  const info = (await infoRes.json()) as UserInfo;

  const db = await getDb();

  // Vincular: o jogador já entrou pelo código e liga a conta VEKN ao próprio cadastro.
  if (linking) {
    const me = await currentPlayer();
    if (!me || me.id !== saved.link) return linkResult("falhou");
    const veknId = info.vekn_id ? String(info.vekn_id) : null;
    if (!veknId) return linkResult("sem-id");
    if (me.veknId && me.veknId !== veknId) return linkResult("diferente");
    const [other] = await db
      .select({ id: schema.players.id })
      .from(schema.players)
      .where(and(ne(schema.players.id, me.id), or(eq(schema.players.veknId, veknId), eq(schema.players.archonUid, info.sub))));
    if (other) return linkResult("em-uso");
    await db.update(schema.players).set({ veknId, archonUid: info.sub }).where(eq(schema.players.id, me.id));
    return linkResult("ok");
  }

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
