"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Player } from "@/db/schema";
import { isProtected, issueRecoveryCodes, needsConfirmation, recordAttempt, recoveryCodesLeft, takeRecoveryCode } from "@/lib/access";
import { logAction } from "@/lib/audit";
import { requirePlayer } from "@/lib/auth";
import { firebaseConfig, firebaseEmulator } from "@/lib/firebaseConfig";
import { readFirebaseToken, type FirebaseIdentity } from "@/lib/firebaseToken";
import { emailHash, setRecoveryEmail } from "@/lib/recovery";
import { securityNotice } from "@/lib/securityNotice";
import { deviceTrusted, signToken, startSession, trustDevice } from "@/lib/session";
import { spendTotp } from "@/lib/totpLogin";
import type { AccessResult } from "./state";

export type FirebaseResult = {
  ok?: true;
  error?: string;
  /** Aparelho novo: falta um código de recuperação ou do autenticador. */
  second?: true;
  /** E-mail confirmado, mas sem conta: segue para o pedido de acesso. */
  token?: string;
  /** Códigos de recuperação, na primeira entrada com e-mail e senha. Depois de guardar, chame de novo para entrar. */
  codes?: string[];
};

const EXPIRED = "Não deu para confirmar o seu login. Tente entrar de novo.";
const BLOCKED = "Muitas tentativas nesta rede. Espere 15 minutos.";

async function identity(idToken: string) {
  if (!firebaseConfig) return null;
  return firebaseEmulator ? readFirebaseToken(String(idToken), firebaseConfig.projectId, "simulador") : readFirebaseToken(String(idToken), firebaseConfig.projectId);
}

/** A conta deste login. Só o Google acha pelo e-mail; e-mail e senha precisa já estar ligado à conta. */
async function findPlayer(who: FirebaseIdentity): Promise<Player | null> {
  const db = await getDb();
  const p = schema.players;
  const [linked] = await db.select().from(p).where(and(eq(p.firebaseUid, who.uid), eq(p.active, true)));
  if (linked || !who.google) return linked ?? null;
  const [byEmail] = await db.select().from(p).where(and(eq(p.emailHash, emailHash(who.email)), eq(p.active, true)));
  return byEmail ?? null;
}

async function checkSecond(playerId: number, code: string) {
  const digits = code.replace(/\s/g, "");
  if (/^\d{6}$/.test(digits)) {
    const db = await getDb();
    const [login] = await db.select().from(schema.passwordLogins).where(eq(schema.passwordLogins.playerId, playerId));
    return login?.totpSecret != null && (await spendTotp(login, digits));
  }
  return (await takeRecoveryCode(code, playerId)) != null;
}

/** Entrar com a conta Google ou com e-mail e senha, já conferidos pelo Firebase. */
export async function firebaseLogin(idToken: string, code: string): Promise<FirebaseResult> {
  const network = await recordAttempt();
  if (!network.allowed) return { error: BLOCKED };
  const who = await identity(idToken);
  if (!who) return { error: EXPIRED };
  const player = await findPlayer(who);
  if (!player) {
    await network.forgive();
    return { token: await signToken({ accessEmail: who.email, accessUid: who.uid }, 20 * 60) };
  }
  const trusted = await deviceTrusted(player);
  const hasSecond = (await isProtected(player.id)) || (await recoveryCodesLeft(player.id)) > 0;
  // O Google tem as próprias verificações. A senha sozinha, ou uma conta de organizador, pede mais uma prova em aparelho novo.
  if (!trusted && (player.isOrganizer || (!who.google && hasSecond))) {
    if (!code) {
      await network.forgive();
      return { second: true };
    }
    const account = await recordAttempt(`segundo:${player.id}`, 10);
    if (!account.allowed) return { error: BLOCKED };
    if (!(await checkSecond(player.id, String(code)))) return { error: "O código não confere ou já foi usado." };
    await account.forgive();
  }
  await network.forgive();
  const db = await getDb();
  // Um código fixo do organizador ao lado deste login anularia a proteção dele.
  await db.update(schema.players).set({ firebaseUid: who.uid, accessCodeHash: null }).where(eq(schema.players.id, player.id));
  if (!trusted) await securityNotice(player.id, `Um aparelho novo entrou na sua conta com ${who.google ? "o Google" : "e-mail e senha"}. Se não foi você, saia de todos os aparelhos e troque a senha.`);
  await trustDevice(player);
  // Os códigos aparecem antes de abrir a sessão, que tiraria a pessoa da tela de entrar. Este aparelho já conta como conhecido.
  if (!who.google && !hasSecond) return { codes: await issueRecoveryCodes(player.id) };
  await startSession(player.id, true);
  return { ok: true };
}

/** Quem já está na conta liga o próprio Google a ela. */
export async function linkGoogle(idToken: string): Promise<AccessResult> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  const who = await identity(idToken);
  if (!who?.google) return { error: EXPIRED };
  if (!(await setRecoveryEmail(player.id, who.email, who.uid))) return { error: "Essa conta Google já está ligada a outro jogador." };
  const db = await getDb();
  await db.update(schema.players).set({ accessCodeHash: null }).where(eq(schema.players.id, player.id));
  await trustDevice(player);
  await securityNotice(player.id, "Uma conta Google foi ligada à sua conta. Se não foi você, saia de todos os aparelhos e avise o organizador.");
  await logAction(player.id, "conta.google", "ligou a conta Google");
  revalidatePath("/minha-conta/acesso");
  return { ok: true };
}
