import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { and, count, eq, gt, inArray, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { generateAccessCode, hashAccessCode } from "./codes";
import { sessionSecret } from "./env";
import { sessionAge } from "./session";

const WINDOW_MS = 15 * 60_000;
/** Alto o bastante para um playgroup inteiro no mesmo Wi-Fi, baixo o bastante para não dar para adivinhar um código. */
const MAX_FAILURES = 20;
const RECOVERY_CODES = 8;
/** Mexer nas chaves de uma conta protegida pede uma confirmação recente. */
const FRESH_SECONDS = 15 * 60;

export async function hasPasskey(playerId: number) {
  const db = await getDb();
  const [hit] = await db.select({ id: schema.passkeys.id }).from(schema.passkeys).where(eq(schema.passkeys.playerId, playerId)).limit(1);
  return Boolean(hit);
}

/** Conta a tentativa antes de conferir o código, para tentativas simultâneas não furarem o limite. */
export async function recordAttempt() {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const ipHash = createHmac("sha256", sessionSecret()).update(`ip:${ip}`).digest("hex");
  const since = new Date(Date.now() - WINDOW_MS);
  const db = await getDb();
  await db.delete(schema.loginAttempts).where(lt(schema.loginAttempts.createdAt, since));
  const [row] = await db.insert(schema.loginAttempts).values({ ipHash }).returning({ id: schema.loginAttempts.id });
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.loginAttempts)
    .where(and(eq(schema.loginAttempts.ipHash, ipHash), gt(schema.loginAttempts.createdAt, since)));
  const forgive = async () => {
    await db.delete(schema.loginAttempts).where(eq(schema.loginAttempts.id, row.id));
  };
  const allowed = n <= MAX_FAILURES;
  // Quem já está bloqueado não aumenta a própria espera ao insistir.
  if (!allowed) await forgive();
  return { allowed, forgive };
}

/** Troca todos os códigos de recuperação do jogador por novos. Os antigos deixam de valer. */
export async function issueRecoveryCodes(playerId: number) {
  const codes = Array.from({ length: RECOVERY_CODES }, generateAccessCode);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.delete(schema.recoveryCodes).where(eq(schema.recoveryCodes.playerId, playerId));
    await tx.insert(schema.recoveryCodes).values(codes.map((c) => ({ playerId, hash: hashAccessCode(c, sessionSecret()) })));
  });
  return codes;
}

export async function recoveryCodesLeft(playerId: number) {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.recoveryCodes).where(eq(schema.recoveryCodes.playerId, playerId));
  return n;
}

/** Gasta um código de recuperação. Apagar e ler na mesma instrução garante o uso único. */
export async function takeRecoveryCode(code: string): Promise<number | null> {
  const db = await getDb();
  const active = db.select({ id: schema.players.id }).from(schema.players).where(eq(schema.players.active, true));
  const [used] = await db
    .delete(schema.recoveryCodes)
    .where(and(eq(schema.recoveryCodes.hash, hashAccessCode(code, sessionSecret())), inArray(schema.recoveryCodes.playerId, active)))
    .returning({ playerId: schema.recoveryCodes.playerId });
  if (!used) return null;
  const left = await recoveryCodesLeft(used.playerId);
  await db.insert(schema.notifications).values({
    playerId: used.playerId,
    text: `Entraram na sua conta com um código de recuperação. ${left === 1 ? "Resta 1 código" : `Restam ${left} códigos`}. Se não foi você, remova as chaves que não reconhece e saia de todos os aparelhos.`,
    href: "/minha-conta/acesso",
  });
  return used.playerId;
}

/** Um link do organizador deixa de valer quando o jogador cria uma chave de acesso depois dele. */
export async function linkStillValid(playerId: number, issuedAt: number) {
  const db = await getDb();
  const [newer] = await db
    .select({ id: schema.passkeys.id })
    .from(schema.passkeys)
    .where(and(eq(schema.passkeys.playerId, playerId), gt(schema.passkeys.createdAt, new Date(issuedAt * 1000))))
    .limit(1);
  return !newer;
}

/** Conta com chave de acesso só muda chaves e códigos logo depois de provar quem é. */
export async function needsConfirmation(playerId: number) {
  return (await hasPasskey(playerId)) && (await sessionAge()) > FRESH_SECONDS;
}
