"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { getDb, schema } from "@/db";
import { hasPasskey, issueRecoveryCodes, needsConfirmation } from "@/lib/access";
import { logAction } from "@/lib/audit";
import { requirePlayer } from "@/lib/auth";
import { deviceLabel, relyingParty } from "@/lib/rp";
import { currentPlayer, startSession } from "@/lib/session";

type Kind = "entrar" | "criar" | "confirmar";
type Result = { ok?: true; error?: string; confirm?: true; codes?: string[] };

const COOKIE = "pb_webauthn";
const TTL = 5 * 60;
const MAX_PASSKEYS = 10;
const EXPIRED = "O pedido expirou. Tente de novo.";

async function site() {
  const h = await headers();
  return relyingParty(h.get("x-forwarded-host") ?? h.get("host") ?? "localhost", h.get("x-forwarded-proto"));
}

async function saveChallenge(challenge: string, kind: Kind, playerId: number | null) {
  const db = await getDb();
  await db.delete(schema.webauthnChallenges).where(lt(schema.webauthnChallenges.expiresAt, new Date()));
  await db.insert(schema.webauthnChallenges).values({ challenge, kind, playerId, expiresAt: new Date(Date.now() + TTL * 1000) });
  (await cookies()).set(COOKIE, challenge, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: TTL,
  });
}

/** Lê e apaga o desafio deste navegador: a mesma resposta nunca serve duas vezes. */
async function takeChallenge(kind: Kind, playerId: number | null) {
  const jar = await cookies();
  const challenge = jar.get(COOKIE)?.value;
  jar.delete(COOKIE);
  if (!challenge) return null;
  const c = schema.webauthnChallenges;
  const db = await getDb();
  const [row] = await db
    .delete(c)
    .where(and(eq(c.challenge, challenge), eq(c.kind, kind), playerId ? eq(c.playerId, playerId) : isNull(c.playerId), gt(c.expiresAt, new Date())))
    .returning({ challenge: c.challenge });
  return row?.challenge ?? null;
}

/** Confere a resposta do aparelho e devolve o dono da chave. */
async function verifyLogin(response: AuthenticationResponseJSON, challenge: string): Promise<number | null> {
  const db = await getDb();
  const [found] = await db
    .select({ key: schema.passkeys })
    .from(schema.passkeys)
    .innerJoin(schema.players, eq(schema.players.id, schema.passkeys.playerId))
    .where(and(eq(schema.passkeys.id, String(response?.id ?? "")), eq(schema.players.active, true)));
  if (!found) return null;
  const { key } = found;
  const { rpID, origin } = await site();
  try {
    const res = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: key.id,
        publicKey: new Uint8Array(Buffer.from(key.publicKey, "base64url")),
        counter: key.counter,
        transports: key.transports,
      },
    });
    if (!res.verified) return null;
    await db
      .update(schema.passkeys)
      .set({ counter: res.authenticationInfo.newCounter, lastUsedAt: new Date() })
      .where(eq(schema.passkeys.id, key.id));
    return key.playerId;
  } catch {
    return null;
  }
}

export async function passkeyLoginOptions() {
  const { rpID } = await site();
  const options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
  await saveChallenge(options.challenge, "entrar", null);
  return options;
}

export async function passkeyLogin(response: AuthenticationResponseJSON): Promise<Result> {
  const challenge = await takeChallenge("entrar", null);
  if (!challenge) return { error: EXPIRED };
  const playerId = await verifyLogin(response, challenge);
  if (!playerId) return { error: "Essa chave não está ligada a nenhuma conta ativa. Se você a removeu do site, apague também do aparelho." };
  await startSession(playerId, true);
  return { ok: true };
}

/** "Confirme que é você": pedido antes de mexer nas chaves quando o login já tem mais de 15 minutos. */
export async function passkeyConfirmOptions() {
  const player = await requirePlayer();
  const { rpID } = await site();
  const db = await getDb();
  const keys = await db.select().from(schema.passkeys).where(eq(schema.passkeys.playerId, player.id));
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "required",
    allowCredentials: keys.map((k) => ({ id: k.id, transports: k.transports })),
  });
  await saveChallenge(options.challenge, "confirmar", player.id);
  return options;
}

export async function passkeyConfirm(response: AuthenticationResponseJSON): Promise<Result> {
  const player = await requirePlayer();
  const challenge = await takeChallenge("confirmar", player.id);
  if (!challenge) return { error: EXPIRED };
  if ((await verifyLogin(response, challenge)) !== player.id) return { error: "Não deu para confirmar. Tente de novo." };
  await startSession(player.id, true);
  return { ok: true };
}

export async function passkeyCreateOptions() {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true as const };
  const db = await getDb();
  const keys = await db.select().from(schema.passkeys).where(eq(schema.passkeys.playerId, player.id));
  if (keys.length >= MAX_PASSKEYS) return { error: `Você já tem ${MAX_PASSKEYS} chaves. Remova uma que não usa mais.` };
  const { rpID } = await site();
  const options = await generateRegistrationOptions({
    rpName: "Powerbase NL",
    rpID,
    userName: player.name,
    userDisplayName: player.name,
    userID: new TextEncoder().encode(`powerbase:${player.id}`),
    excludeCredentials: keys.map((k) => ({ id: k.id, transports: k.transports })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await saveChallenge(options.challenge, "criar", player.id);
  return { options };
}

/** Guarda a chave nova. Na primeira, o código fixo deixa de valer e saem os códigos de recuperação. */
export async function passkeyCreate(response: RegistrationResponseJSON): Promise<Result> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  const challenge = await takeChallenge("criar", player.id);
  if (!challenge) return { error: EXPIRED };
  const { rpID, origin } = await site();
  const res = await verifyRegistrationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  }).catch(() => null);
  if (!res?.verified) return { error: "O aparelho não confirmou a chave. Tente de novo." };

  const { credential } = res.registrationInfo;
  const label = deviceLabel((await headers()).get("user-agent") ?? "");
  const first = !(await hasPasskey(player.id));
  const db = await getDb();
  const [saved] = await db
    .insert(schema.passkeys)
    .values({
      id: credential.id,
      playerId: player.id,
      publicKey: Buffer.from(credential.publicKey).toString("base64url"),
      counter: credential.counter,
      transports: (credential.transports ?? []).map(String).slice(0, 8),
      label,
    })
    .onConflictDoNothing()
    .returning({ id: schema.passkeys.id });
  if (!saved) return { error: "Essa chave já está cadastrada." };

  let codes: string[] | undefined;
  if (first) {
    codes = await issueRecoveryCodes(player.id);
    // Um código fixo ao lado da chave anularia a proteção dela.
    await db.update(schema.players).set({ accessCodeHash: null }).where(eq(schema.players.id, player.id));
  }
  await db.insert(schema.notifications).values({
    playerId: player.id,
    text: `Nova chave de acesso criada (${label}). Se não foi você, remova a chave e saia de todos os aparelhos.`,
    href: "/minha-conta/acesso",
  });
  await logAction(player.id, "conta.chave", `criou uma chave de acesso (${label})`);
  revalidatePath("/minha-conta/acesso");
  return { ok: true, codes };
}

export async function removePasskey(id: string): Promise<Result> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  const db = await getDb();
  const [gone] = await db
    .delete(schema.passkeys)
    .where(and(eq(schema.passkeys.id, String(id)), eq(schema.passkeys.playerId, player.id)))
    .returning({ label: schema.passkeys.label });
  if (!gone) return { error: "Chave não encontrada." };
  await logAction(player.id, "conta.chave", `removeu uma chave de acesso (${gone.label})`);
  revalidatePath("/minha-conta/acesso");
  return { ok: true };
}

export async function newRecoveryCodes(): Promise<Result> {
  const player = await currentPlayer();
  if (!player || !(await hasPasskey(player.id))) return { error: "Crie uma chave de acesso primeiro." };
  if (await needsConfirmation(player.id)) return { confirm: true };
  const codes = await issueRecoveryCodes(player.id);
  await logAction(player.id, "conta.recuperacao", "gerou novos códigos de recuperação");
  revalidatePath("/minha-conta/acesso");
  return { ok: true, codes };
}
