import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { and, count, eq, gt, inArray, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { generateAccessCode, hashAccessCode } from "./codes";
import { sessionSecret } from "./env";
import { securityNotice } from "./securityNotice";
import { sessionAge } from "./session";

const WINDOW_MS = 15 * 60_000;
/** Alto o bastante para um playgroup inteiro no mesmo Wi-Fi, baixo o bastante para não dar para adivinhar um código. */
const MAX_FAILURES = 20;
const RECOVERY_CODES = 8;
/** Mexer nas chaves de uma conta protegida pede uma confirmação recente. */
const FRESH_SECONDS = 15 * 60;

/** Quantas formas próprias de entrar o jogador tem: chaves de acesso mais a senha com autenticador. */
export async function ownMethods(playerId: number) {
  const db = await getDb();
  const [keys, passwords] = await Promise.all([
    db.select({ n: count() }).from(schema.passkeys).where(eq(schema.passkeys.playerId, playerId)),
    db.select({ n: count() }).from(schema.passwordLogins).where(eq(schema.passwordLogins.playerId, playerId)),
  ]);
  return keys[0].n + passwords[0].n;
}

/** A conta já tem chave de acesso ou senha com autenticador, e não usa mais o código do organizador. */
export async function isProtected(playerId: number) {
  return (await ownMethods(playerId)) > 0;
}

/** Na primeira forma própria de entrar: o código do organizador morre e saem os códigos de recuperação. */
export async function protectAccount(playerId: number) {
  const codes = await issueRecoveryCodes(playerId);
  const db = await getDb();
  // Um código fixo ao lado da chave ou da senha anularia a proteção delas.
  await db.update(schema.players).set({ accessCodeHash: null }).where(eq(schema.players.id, playerId));
  return codes;
}

/** Alvo de limite por rede, separado por finalidade. */
export async function networkTarget(purpose: string) {
  const h = await headers();
  return `${purpose}:${h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local"}`;
}

/**
 * Conta a tentativa antes de conferir, para tentativas simultâneas não furarem o limite.
 * Sem `target`, o limite é por rede; com ele, por conta.
 */
export async function recordAttempt(target?: string, max = MAX_FAILURES) {
  const ipHash = createHmac("sha256", sessionSecret()).update(target ?? (await networkTarget("ip"))).digest("hex");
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
  const allowed = n <= max;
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

/** Gasta um código de recuperação; com `owner`, só se for dele. Apagar e ler na mesma instrução garante o uso único. */
export async function takeRecoveryCode(code: string, owner?: number): Promise<number | null> {
  const db = await getDb();
  const active = db.select({ id: schema.players.id }).from(schema.players).where(eq(schema.players.active, true));
  const [used] = await db
    .delete(schema.recoveryCodes)
    .where(and(eq(schema.recoveryCodes.hash, hashAccessCode(code, sessionSecret())), inArray(schema.recoveryCodes.playerId, active), owner == null ? undefined : eq(schema.recoveryCodes.playerId, owner)))
    .returning({ playerId: schema.recoveryCodes.playerId });
  if (!used) return null;
  const left = await recoveryCodesLeft(used.playerId);
  await securityNotice(
    used.playerId,
    `Entraram na sua conta com um código de recuperação. ${left === 1 ? "Resta 1 código" : `Restam ${left} códigos`}. Se não foi você, remova as chaves que não reconhece e saia de todos os aparelhos.`,
  );
  return used.playerId;
}

/** Um link do organizador deixa de valer quando o jogador cria uma chave de acesso ou senha depois dele. */
export async function linkStillValid(playerId: number, issuedAt: number) {
  const db = await getDb();
  const since = new Date(issuedAt * 1000);
  const [keys, passwords] = await Promise.all([
    db.select({ n: count() }).from(schema.passkeys).where(and(eq(schema.passkeys.playerId, playerId), gt(schema.passkeys.createdAt, since))),
    db.select({ n: count() }).from(schema.passwordLogins).where(and(eq(schema.passwordLogins.playerId, playerId), gt(schema.passwordLogins.createdAt, since))),
  ]);
  return keys[0].n + passwords[0].n === 0;
}

/** Conta protegida só muda chaves, senha e códigos logo depois de provar quem é. */
export async function needsConfirmation(playerId: number) {
  return (await isProtected(playerId)) && (await sessionAge()) > FRESH_SECONDS;
}
