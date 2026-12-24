import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { recordAttempt } from "./access";
import { sessionSecret } from "./env";
import { sendMail } from "./mail";
import { seal, unseal } from "./secrets";

const MINUTES = 10;
const MAX_TRIES = 5;
/** Envios por jogador a cada 15 minutos: protege a caixa de entrada dele e o limite diário da conta de e-mail. */
const MAX_SENDS = 5;

type Kind = "entrar" | "vincular";

const digest = (kind: Kind, playerId: number, code: string) =>
  createHmac("sha256", sessionSecret()).update(`email:${kind}:${playerId}:${code}`).digest("hex");

export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 2)}${"•".repeat(Math.max(2, Math.min(6, user.length - 2)))}@${domain}`;
}

/** Manda um código de 6 números. Um envio novo cancela o anterior. */
export async function sendEmailCode(kind: Kind, playerId: number, email: string): Promise<string | null> {
  const sends = await recordAttempt(`email:${playerId}`, MAX_SENDS);
  if (!sends.allowed) return "Já mandamos vários códigos. Espere 15 minutos para pedir outro.";
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const values = { hash: digest(kind, playerId, code), email: seal(email, sessionSecret()), tries: 0, expiresAt: new Date(Date.now() + MINUTES * 60_000) };
  const db = await getDb();
  await db
    .insert(schema.emailCodes)
    .values({ playerId, kind, ...values })
    .onConflictDoUpdate({ target: [schema.emailCodes.playerId, schema.emailCodes.kind], set: values });
  const sent = await sendMail(
    email,
    `${code} é o seu código do Powerbase NL`,
    `Seu código é ${code}. Ele vale por ${MINUTES} minutos.\n\nDigite só no site do Powerbase NL. Ninguém do grupo vai pedir esse código, nem o organizador.\n\n${
      kind === "entrar" ? "Se não foi você, alguém sabe a sua senha: entre no site e troque em Minha conta." : "Se não foi você, ignore esta mensagem."
    }`,
  );
  return sent ? null : "Não deu para mandar o e-mail agora. Tente de novo, ou entre com a chave de acesso ou um código de recuperação.";
}

/** Confere e gasta o código. Devolve o e-mail que o recebeu. */
export async function takeEmailCode(kind: Kind, playerId: number, code: string): Promise<string | null> {
  const digits = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return null;
  const t = schema.emailCodes;
  const mine = and(eq(t.playerId, playerId), eq(t.kind, kind));
  const db = await getDb();
  // Conta a tentativa antes de comparar, para tentativas simultâneas não passarem do limite.
  const [row] = await db
    .update(t)
    .set({ tries: sql`${t.tries} + 1` })
    .where(and(mine, lt(t.tries, MAX_TRIES), gt(t.expiresAt, new Date())))
    .returning();
  if (!row || !timingSafeEqual(Buffer.from(row.hash), Buffer.from(digest(kind, playerId, digits)))) return null;
  const used = await db.delete(t).where(and(mine, eq(t.hash, row.hash))).returning({ id: t.playerId });
  return used.length ? unseal(row.email, sessionSecret()) : null;
}
