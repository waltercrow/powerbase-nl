import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lt, ne, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { networkTarget, recordAttempt } from "./access";
import { sessionSecret } from "./env";
import { sendMail } from "./mail";
import { seal } from "./secrets";
import { securityNotice } from "./securityNotice";

const MINUTES = 10;
const MAX_TRIES = 5;

const hmac = (text: string) => createHmac("sha256", sessionSecret()).update(text).digest("hex");
/** Para achar a conta pelo e-mail sem guardar o endereço aberto no banco. */
export const emailHash = (email: string) => hmac(`endereco:${email}`);

/** O aparelho que pediu acesso guarda o segredo; o banco, só o hash. */
export const deviceHash = (secret: string) => hmac(`aparelho:${secret}`);

/** Manda um código a um e-mail digitado por quem ainda não entrou. A resposta é igual tendo conta ou não. */
export async function sendRecoveryCode(email: string): Promise<string | null> {
  const owner = emailHash(email);
  const limits = [
    await recordAttempt(await networkTarget("envio"), 15),
    await recordAttempt(`envio:${owner}`, 4),
    // Protege o limite diário da conta de e-mail, que também atende os logins.
    await recordAttempt("envio:todos", 40),
  ];
  if (limits.some((l) => !l.allowed)) return "Já mandamos vários códigos. Espere 15 minutos para pedir outro.";
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const values = { codeHash: hmac(`recuperar:${owner}:${code}`), tries: 0, expiresAt: new Date(Date.now() + MINUTES * 60_000) };
  const db = await getDb();
  await db.delete(schema.emailChallenges).where(lt(schema.emailChallenges.expiresAt, new Date()));
  await db.insert(schema.emailChallenges).values({ emailHash: owner, ...values }).onConflictDoUpdate({ target: schema.emailChallenges.emailHash, set: values });
  const sent = await sendMail(
    email,
    `${code} é o seu código do Powerbase NL`,
    `Seu código para recuperar ou pedir acesso é ${code}. Ele vale por ${MINUTES} minutos.\n\nDigite só no site do Powerbase NL. Ninguém do grupo vai pedir esse código, nem o organizador.\n\nSe não foi você, ignore esta mensagem: sem o código, ninguém entra.`,
  );
  return sent ? null : "Não deu para mandar o e-mail agora. Tente de novo em alguns minutos.";
}

/** Confere e gasta o código. */
export async function takeRecoveryEmailCode(email: string, code: string): Promise<boolean> {
  const digits = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return false;
  const owner = emailHash(email);
  const t = schema.emailChallenges;
  const db = await getDb();
  // Conta a tentativa antes de comparar, para tentativas simultâneas não passarem do limite.
  const [row] = await db
    .update(t)
    .set({ tries: sql`${t.tries} + 1` })
    .where(and(eq(t.emailHash, owner), lt(t.tries, MAX_TRIES), gt(t.expiresAt, new Date())))
    .returning();
  if (!row || !timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(hmac(`recuperar:${owner}:${digits}`)))) return false;
  const used = await db.delete(t).where(and(eq(t.emailHash, owner), eq(t.codeHash, row.codeHash))).returning({ id: t.emailHash });
  return used.length > 0;
}

/** Guarda o e-mail já confirmado como caminho de volta para a conta. Falso se for de outra conta. */
export async function setRecoveryEmail(playerId: number, email: string, firebaseUid?: string | null): Promise<boolean> {
  const hash = emailHash(email);
  const db = await getDb();
  const [other] = await db
    .select({ id: schema.players.id })
    .from(schema.players)
    .where(and(firebaseUid ? or(eq(schema.players.emailHash, hash), eq(schema.players.firebaseUid, firebaseUid)) : eq(schema.players.emailHash, hash), ne(schema.players.id, playerId)));
  if (other) return false;
  const [me] = await db.select({ hash: schema.players.emailHash }).from(schema.players).where(eq(schema.players.id, playerId));
  // O aviso sai antes da troca, para chegar também ao e-mail antigo.
  if (me?.hash && me.hash !== hash) await securityNotice(playerId, "O e-mail de recuperação da sua conta foi trocado. Se não foi você, saia de todos os aparelhos e avise o organizador.");
  await db.update(schema.players).set({ email: seal(email, sessionSecret()), emailHash: hash, ...(firebaseUid ? { firebaseUid } : {}) }).where(eq(schema.players.id, playerId));
  return true;
}
