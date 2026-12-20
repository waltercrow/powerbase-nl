import "server-only";

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET ausente ou curta (mínimo 32 caracteres).");
  }
  return "dev-secret-nao-use-em-producao-0123456789";
}

export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function archonConfig() {
  const clientId = process.env.ARCHON_CLIENT_ID;
  const clientSecret = process.env.ARCHON_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    baseUrl: (process.env.ARCHON_BASE_URL ?? "https://archon.vekn.net").replace(/\/$/, ""),
    redirectUri: `${appUrl()}/api/auth/archon/callback`,
  };
}
