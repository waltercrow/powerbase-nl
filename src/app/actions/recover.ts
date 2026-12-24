"use server";

import { revalidatePath } from "next/cache";
import { randomBytes, randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";
import { and, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { needsConfirmation, networkTarget, recordAttempt } from "@/lib/access";
import { logAction } from "@/lib/audit";
import { requireOrganizer, requirePlayer } from "@/lib/auth";
import { takeEmailCode } from "@/lib/emailCode";
import { sessionSecret } from "@/lib/env";
import { mailEnabled, sendMail } from "@/lib/mail";
import { notifyOrganizers } from "@/lib/notify";
import { deviceHash, emailHash, sendRecoveryCode, setRecoveryEmail, takeRecoveryEmailCode } from "@/lib/recovery";
import { relyingParty } from "@/lib/rp";
import { seal, unseal } from "@/lib/secrets";
import { securityNotice } from "@/lib/securityNotice";
import { signToken, startSession, verifyToken } from "@/lib/session";
import type { AccessResult, ActionState } from "./state";

const OFF = "A recuperação por e-mail ainda não está ligada.";

function readEmail(raw: string) {
  const parsed = z.email().max(200).safeParse(String(raw).trim().toLowerCase());
  return parsed.success ? parsed.data : null;
}

export async function askRecoveryCode(address: string): Promise<AccessResult> {
  if (!(await mailEnabled())) return { error: OFF };
  const email = readEmail(address);
  if (!email) return { error: "Confira o e-mail digitado." };
  const error = await sendRecoveryCode(email);
  return error ? { error } : { ok: true };
}

export type RecoverResult = AccessResult & { /** E-mail confirmado, mas sem conta: segue para o pedido de acesso. */ token?: string };

export async function recoverAccess(address: string, code: string): Promise<RecoverResult> {
  const email = readEmail(address);
  if (!email || !(await takeRecoveryEmailCode(email, String(code)))) return { error: "O código não confere ou expirou. Confira o mais recente ou peça outro." };
  const db = await getDb();
  const [player] = await db.select().from(schema.players).where(eq(schema.players.emailHash, emailHash(email)));
  if (player) {
    if (!player.active) return { error: "Essa conta está inativa. Fale com o organizador." };
    // A conta de organizador abre todas as outras: só o e-mail não basta para recuperá-la.
    if (player.isOrganizer) return { error: "Conta de organizador não é recuperada só pelo e-mail. Use um código de recuperação na tela de entrar." };
    await securityNotice(player.id, "Sua conta foi recuperada pelo e-mail. Se não foi você, troque a senha do seu e-mail, remova as chaves que não reconhece e saia de todos os aparelhos.");
    await logAction(player.id, "conta.recuperacao", "recuperou o acesso pelo e-mail");
    await startSession(player.id, true);
    return { ok: true };
  }
  return { token: await signToken({ accessEmail: email }, 20 * 60) };
}

/** Quem a pessoa diz ser: um jogador da lista (menos organizadores) ou um nome novo. */
async function readWho(playerId: number | null, name: string): Promise<{ playerId: number | null; name: string } | { error: string }> {
  if (playerId != null) {
    const db = await getDb();
    const [p] = await db
      .select({ name: schema.players.name })
      .from(schema.players)
      .where(and(eq(schema.players.id, Number(playerId)), eq(schema.players.active, true), eq(schema.players.isOrganizer, false)));
    return p ? { playerId: Number(playerId), name: p.name } : { error: "Jogador não encontrado." };
  }
  const who = String(name).trim().replace(/\s+/g, " ");
  return who.length < 2 || who.length > 40 ? { error: "O nome precisa ter de 2 a 40 letras." } : { playerId: null, name: who };
}

const DEVICE_COOKIE = "pb_access";
const DEVICE_DAYS = 7;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

/** Pede acesso sem e-mail: o aparelho guarda um segredo e só ele entra depois que o organizador liberar. */
export async function requestDeviceAccess(playerId: number | null, name: string): Promise<AccessResult & { matchCode?: string }> {
  // Com o e-mail ligado, cada um se resolve por ele: não abre um segundo caminho.
  if (await mailEnabled()) return { error: "Agora a recuperação é pelo e-mail. Recarregue a página." };
  const attempt = await recordAttempt(await networkTarget("pedido"), 10);
  if (!attempt.allowed) return { error: "Muitos pedidos nesta rede. Espere 15 minutos." };
  const who = await readWho(playerId, name);
  if ("error" in who) return who;
  const db = await getDb();
  const t = schema.accessRequests;
  await db.delete(t).where(and(isNotNull(t.deviceHash), lt(t.createdAt, daysAgo(DEVICE_DAYS))));
  const jar = await cookies();
  const old = jar.get(DEVICE_COOKIE)?.value;
  if (old) await db.delete(t).where(eq(t.deviceHash, deviceHash(old)));
  const secret = randomBytes(32).toString("base64url");
  const matchCode = String(randomInt(1000, 10_000));
  await db.insert(t).values({ deviceHash: deviceHash(secret), matchCode, ...who });
  jar.set(DEVICE_COOKIE, secret, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DEVICE_DAYS * 86_400 });
  await notifyOrganizers(`${who.name} pediu acesso ao site (número ${matchCode}). Confira se é a pessoa certa.`, "/organizador/jogadores#pedidos");
  return { ok: true, matchCode };
}

/** O aparelho que pediu pergunta se já foi liberado. Liberado, entra e o pedido é gasto. */
export async function claimDeviceAccess(): Promise<{ state: "in" | "waiting" | "gone" }> {
  const jar = await cookies();
  const secret = jar.get(DEVICE_COOKIE)?.value;
  if (!secret) return { state: "gone" };
  const t = schema.accessRequests;
  const mine = eq(t.deviceHash, deviceHash(secret));
  const db = await getDb();
  const [used] = await db.delete(t).where(and(mine, isNotNull(t.playerId), gt(t.approvedAt, daysAgo(DEVICE_DAYS)))).returning({ playerId: t.playerId });
  if (!used) {
    const [waiting] = await db.select({ id: t.id }).from(t).where(and(mine, gt(t.createdAt, daysAgo(DEVICE_DAYS))));
    return { state: waiting ? "waiting" : "gone" };
  }
  jar.delete(DEVICE_COOKIE);
  const [player] = await db.select().from(schema.players).where(eq(schema.players.id, used.playerId ?? 0));
  if (!player || !player.active || player.isOrganizer) return { state: "gone" };
  await securityNotice(player.id, "Um aparelho novo entrou na sua conta com a liberação do organizador. Se não foi você, saia de todos os aparelhos e avise o organizador.");
  await startSession(player.id, true);
  return { state: "in" };
}

/** Quem confirmou o e-mail diz quem é. O organizador só confere, uma vez. */
export async function requestAccess(token: string, playerId: number | null, name: string): Promise<AccessResult> {
  const saved = await verifyToken<{ accessEmail?: string }>(String(token));
  if (!saved?.accessEmail) return { error: "O pedido expirou. Comece de novo." };
  const hash = emailHash(saved.accessEmail);
  const db = await getDb();
  const who = await readWho(playerId, name);
  if ("error" in who) return who;
  const values = { email: seal(saved.accessEmail, sessionSecret()), ...who, createdAt: new Date() };
  const [before] = await db.select({ id: schema.accessRequests.id }).from(schema.accessRequests).where(eq(schema.accessRequests.emailHash, hash));
  await db.insert(schema.accessRequests).values({ emailHash: hash, ...values }).onConflictDoUpdate({ target: schema.accessRequests.emailHash, set: values });
  if (!before) await notifyOrganizers(`${who.name} pediu acesso ao site. Confira se é a pessoa certa.`, "/organizador/jogadores#pedidos");
  return { ok: true };
}

export async function decideAccess(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const t = schema.accessRequests;
  const approve = formData.get("decision") === "aprovar";
  const [seen] = await db.select({ email: t.email }).from(t).where(eq(t.id, id));
  // Ler e resolver na mesma instrução: dois toques no botão não aprovam duas vezes.
  // Pedido por aparelho aprovado continua na tabela até o aparelho entrar.
  const pending = and(eq(t.id, id), isNull(t.approvedAt));
  const [req] = approve && seen && !seen.email ? await db.update(t).set({ approvedAt: new Date() }).where(pending).returning() : await db.delete(t).where(pending).returning();
  revalidatePath("/organizador/jogadores");
  if (!req) return { error: "Esse pedido já foi resolvido." };
  if (!approve) {
    await logAction(me.id, "jogador.acesso", `recusou o pedido de acesso de ${req.name}`);
    return { message: `Pedido de ${req.name} recusado.` };
  }
  if (!req.email || !req.emailHash) {
    if (req.playerId == null) {
      const [added] = await db.insert(schema.players).values({ name: req.name }).returning({ id: schema.players.id });
      await db.update(t).set({ playerId: added.id }).where(eq(t.id, id));
      revalidatePath("/jogadores");
    }
    await logAction(me.id, "jogador.acesso", `aprovou o acesso de ${req.name} em um aparelho`);
    return { message: `Acesso de ${req.name} liberado. A tela dele entra sozinha.` };
  }
  const email = unseal(req.email, sessionSecret());
  if (req.playerId != null) {
    if (!(await setRecoveryEmail(req.playerId, email))) return { error: "Esse e-mail já está em outra conta." };
  } else {
    const added = await db.insert(schema.players).values({ name: req.name, email: req.email, emailHash: req.emailHash }).onConflictDoNothing().returning({ id: schema.players.id });
    if (!added.length) return { error: "Esse e-mail já está em outra conta." };
    revalidatePath("/jogadores");
  }
  await logAction(me.id, "jogador.acesso", `aprovou o pedido de acesso de ${req.name}`);
  const h = await headers();
  const { origin } = relyingParty(h.get("x-forwarded-host") ?? h.get("host") ?? "localhost", h.get("x-forwarded-proto"));
  const sent = await sendMail(email, "Seu acesso ao Powerbase NL foi liberado", `Olá, ${req.name.split(" ")[0]}! Seu acesso foi liberado.\n\nEntre em ${origin}/entrar/recuperar com este e-mail e crie a sua chave de acesso ou a sua senha.`);
  return { message: `Acesso de ${req.name} liberado.${sent ? " O site avisou por e-mail." : " O e-mail de aviso falhou, mas a pessoa já pode entrar em Recuperar acesso."}` };
}

/** O próprio jogador cadastra ou troca o e-mail de recuperação, com o código que chegou nele. */
export async function saveRecoveryEmail(code: string): Promise<AccessResult> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  const email = await takeEmailCode("vincular", player.id, String(code));
  if (!email) return { error: "O código do e-mail não confere ou expirou. Peça outro." };
  if (!(await setRecoveryEmail(player.id, email))) return { error: "Esse e-mail já está em outra conta." };
  await logAction(player.id, "conta.recuperacao", "cadastrou o e-mail de recuperação");
  revalidatePath("/minha-conta/acesso");
  return { ok: true };
}
