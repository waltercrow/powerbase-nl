import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";

export type FirebaseIdentity = { uid: string; email: string; google: boolean };

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
/** O login no Firebase precisa ser recente: um token antigo copiado não abre a conta. */
const MAX_AGE_SECONDS = 30 * 60;

/** Confere a assinatura do Google, o projeto, a idade do login e se o e-mail foi confirmado. */
export async function readFirebaseToken(token: string, projectId: string, keys: JWTVerifyGetKey | "simulador" = googleKeys): Promise<FirebaseIdentity | null> {
  let claims: JWTPayload & { auth_time?: number; email?: string; email_verified?: boolean; firebase?: { sign_in_provider?: string } };
  try {
    claims = keys === "simulador" ? decodeJwt(token) : (await jwtVerify(token, keys, { algorithms: ["RS256"], issuer: `https://securetoken.google.com/${projectId}`, audience: projectId })).payload;
  } catch {
    return null;
  }
  const age = Date.now() / 1000 - (claims.auth_time ?? 0);
  if (!claims.sub || !claims.email || claims.email_verified !== true || age > MAX_AGE_SECONDS) return null;
  return { uid: claims.sub, email: claims.email.trim().toLowerCase(), google: claims.firebase?.sign_in_provider === "google.com" };
}
