import { NextResponse } from "next/server";
import { archonConfig, appUrl } from "@/lib/env";
import { codeChallenge, randomToken } from "@/lib/pkce";
import { signToken } from "@/lib/session";

// Inicia o login com VEKN ID: manda o jogador à tela de consentimento do Archon (OAuth2 + PKCE).
export async function GET() {
  const cfg = archonConfig();
  if (!cfg) return NextResponse.redirect(`${appUrl()}/entrar`);

  const verifier = randomToken(48);
  const state = randomToken(24);
  const url = new URL(`${cfg.baseUrl}/consent`);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    scope: "profile:read",
    state,
    code_challenge: await codeChallenge(verifier),
    code_challenge_method: "S256",
  }).toString();

  const res = NextResponse.redirect(url);
  res.cookies.set("pb_oauth", await signToken({ verifier, state }, 600), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/archon",
    maxAge: 600,
  });
  return res;
}
