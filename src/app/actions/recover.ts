"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { needsConfirmation } from "@/lib/access";
import { logAction } from "@/lib/audit";
import { requireOrganizer, requirePlayer } from "@/lib/auth";
import { takeEmailCode } from "@/lib/emailCode";
import { sessionSecret } from "@/lib/env";
import { mailEnabled, sendMail } from "@/lib/mail";
import { notifyOrganizers } from "@/lib/notify";
import { emailHash, sendRecoveryCode, setRecoveryEmail, takeRecoveryEmailCode } from "@/lib/recovery";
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
  if (!mailEnabled()) return { error: OFF };
  const email = readEmail(address);
  if (!email) return { error: "Confira o e-mail digitado." };
  const error = await sendRecoveryCode(email);
  return error ? { error } : { ok: true };
}

export type RecoverResult = AccessResult & { /** E-mail confirmado, mas sem conta: segue para o pedido de acesso. */ token?: string; players?: { id: number; name: string }[] };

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
  const players = await db
    .select({ id: schema.players.id, name: schema.players.name })
    .from(schema.players)
    .where(and(eq(schema.players.active, true), eq(schema.players.isOrganizer, false)))
    .orderBy(asc(schema.players.name));
  return { token: await signToken({ accessEmail: email }, 20 * 60), players };
}

/** Quem confirmou o e-mail diz quem é. O organizador só confere, uma vez. */
export async function requestAccess(token: string, playerId: number | null, name: string): Promise<AccessResult> {
  const saved = await verifyToken<{ accessEmail?: string }>(String(token));
  if (!saved?.accessEmail) return { error: "O pedido expirou. Comece de novo." };
  const hash = emailHash(saved.accessEmail);
  const db = await getDb();
  let who: string;
  if (playerId != null) {
    const [p] = await db
      .select({ name: schema.players.name })
      .from(schema.players)
      .where(and(eq(schema.players.id, Number(playerId)), eq(schema.players.active, true), eq(schema.players.isOrganizer, false)));
    if (!p) return { error: "Jogador não encontrado." };
    who = p.name;
  } else {
    who = String(name).trim().replace(/\s+/g, " ");
    if (who.length < 2 || who.length > 40) return { error: "O nome precisa ter de 2 a 40 letras." };
  }
  const values = { email: seal(saved.accessEmail, sessionSecret()), playerId: playerId == null ? null : Number(playerId), name: who, createdAt: new Date() };
  const [before] = await db.select({ id: schema.accessRequests.id }).from(schema.accessRequests).where(eq(schema.accessRequests.emailHash, hash));
  await db.insert(schema.accessRequests).values({ emailHash: hash, ...values }).onConflictDoUpdate({ target: schema.accessRequests.emailHash, set: values });
  if (!before) await notifyOrganizers(`${who} pediu acesso ao site. Confira se é a pessoa certa.`, "/organizador/jogadores#pedidos");
  return { ok: true };
}

export async function decideAccess(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  // Apagar e ler juntos: dois toques no botão não aprovam duas vezes.
  const [req] = await db.delete(schema.accessRequests).where(eq(schema.accessRequests.id, id)).returning();
  if (!req) return { error: "Esse pedido já foi resolvido." };
  revalidatePath("/organizador/jogadores");
  if (formData.get("decision") !== "aprovar") {
    await logAction(me.id, "jogador.acesso", `recusou o pedido de acesso de ${req.name}`);
    return { message: `Pedido de ${req.name} recusado.` };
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
