"use server";

import { revalidatePath } from "next/cache";
import { and, eq, lt } from "drizzle-orm";
import QRCode from "qrcode";
import { z } from "zod";
import { getDb, schema } from "@/db";
import type { Player } from "@/db/schema";
import { isProtected, needsConfirmation, protectAccount, recordAttempt } from "@/lib/access";
import { logAction } from "@/lib/audit";
import { requirePlayer } from "@/lib/auth";
import { maskEmail, sendEmailCode, takeEmailCode } from "@/lib/emailCode";
import { sessionSecret } from "@/lib/env";
import { mailEnabled } from "@/lib/mail";
import { PASSWORD_MAX, passwordRules } from "@/lib/password";
import { checkPassword, hashPassword, seal, unseal } from "@/lib/secrets";
import { securityNotice } from "@/lib/securityNotice";
import { signToken, startSession, verifyToken } from "@/lib/session";
import { setRecoveryEmail } from "@/lib/recovery";
import { matchTotp, newTotpSecret, totpUri } from "@/lib/totp";
import type { AccessResult, SecondFactor } from "./state";

const BLOCKED = "Muitas tentativas erradas. Espere 15 minutos, ou entre com a chave de acesso.";
const WRONG = "Usuário ou senha não conferem.";
const BAD_CODE = "O código não confere ou já foi usado. Digite o mais recente.";
const FACTOR_NAME: Record<SecondFactor, string> = { app: "o aplicativo autenticador", email: "o e-mail" };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");

type Login = typeof schema.passwordLogins.$inferSelect;
type Checked = { state: "ok" | "wrong" | "failed"; need?: undefined } | { state: "need"; need: AccessResult };

/** O código do autenticador é gasto na mesma instrução que o aceita. */
async function spendTotp(login: Login, code: string) {
  const step = matchTotp(unseal(login.totpSecret!, sessionSecret()), code);
  if (step == null) return false;
  const db = await getDb();
  const t = schema.passwordLogins;
  const used = await db
    .update(t)
    .set({ lastStep: step })
    .where(and(eq(t.playerId, login.playerId), lt(t.lastStep, step)))
    .returning({ id: t.playerId });
  return used.length > 0;
}

/** Confere a senha e depois o segundo fator. Sem código, diz qual falta (e manda o e-mail, se for o caso). */
async function checkBoth(login: Login | null, password: string, code: string): Promise<Checked> {
  const right = await checkPassword(password.slice(0, PASSWORD_MAX), login?.passwordHash ?? null);
  if (!right || !login) return { state: "wrong" };
  if (login.totpSecret) {
    if (!code) return { state: "need", need: { need: "app" } };
    return { state: (await spendTotp(login, code)) ? "ok" : "failed" };
  }
  if (!login.email) return { state: "wrong" };
  if (code) return { state: (await takeEmailCode("entrar", login.playerId, code)) ? "ok" : "failed" };
  const email = unseal(login.email, sessionSecret());
  const error = await sendEmailCode("entrar", login.playerId, email);
  return { state: "need", need: error ? { error } : { need: "email", sentTo: maskEmail(email) } };
}

/** Entrar com VEKN ID (ou o nome do site) e senha; em seguida, o código do segundo fator. */
export async function passwordLogin(user: string, password: string, code: string): Promise<AccessResult> {
  const network = await recordAttempt();
  if (!network.allowed) return { error: BLOCKED };
  const who = norm(String(user));
  const db = await getDb();
  const rows = await db
    .select({ login: schema.passwordLogins, name: schema.players.name, veknId: schema.players.veknId })
    .from(schema.passwordLogins)
    .innerJoin(schema.players, eq(schema.players.id, schema.passwordLogins.playerId))
    .where(eq(schema.players.active, true));
  // Com nomes iguais o site não escolhe por você: entra pelo VEKN ID.
  const byId = rows.filter((r) => r.veknId === who);
  const byName = rows.filter((r) => norm(r.name) === who);
  const hit = byId[0] ?? (byName.length === 1 ? byName[0] : null);
  const account = await recordAttempt(`usuario:${who}`, 10);
  if (!account.allowed) return { error: BLOCKED };
  const checked = await checkBoth(hit?.login ?? null, String(password), String(code));
  if (checked.state === "wrong") return { error: WRONG };
  if (checked.state === "failed") return { error: BAD_CODE };
  await Promise.all([network.forgive(), account.forgive()]);
  if (checked.state === "need") return checked.need;
  await startSession(hit!.login.playerId, true);
  return { ok: true };
}

async function ownLogin(playerId: number) {
  const db = await getDb();
  const [login] = await db.select().from(schema.passwordLogins).where(eq(schema.passwordLogins.playerId, playerId));
  return login ?? null;
}

/** "Confirme que é você" para quem usa senha. */
export async function passwordConfirm(password: string, code: string): Promise<AccessResult> {
  const player = await requirePlayer();
  const attempt = await recordAttempt(`confirmar:${player.id}`, 10);
  if (!attempt.allowed) return { error: BLOCKED };
  const checked = await checkBoth(await ownLogin(player.id), String(password), String(code));
  if (checked.state === "wrong") return { error: "A senha não confere." };
  if (checked.state === "failed") return { error: BAD_CODE };
  await attempt.forgive();
  if (checked.state === "need") return checked.need;
  await startSession(player.id, true);
  return { ok: true };
}

type Setup = AccessResult & { setup?: { secret: string; uri: string; svg: string; token: string } };

/** Gera o QR code do autenticador. O segredo só vai para o banco depois que o primeiro código confere. */
export async function startAuthenticator(): Promise<Setup> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  const secret = newTotpSecret();
  const uri = totpUri(secret, player.veknId ?? player.name);
  const svg = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
  const token = await signToken({ totpSetup: secret, totpFor: player.id }, 15 * 60);
  return { ok: true, setup: { secret, uri, svg, token } };
}

/** Manda o código que confirma o e-mail escolhido como segundo fator. */
export async function startEmail(address: string): Promise<AccessResult> {
  const player = await requirePlayer();
  if (!(await mailEnabled())) return { error: "O e-mail ainda não está disponível. Use o aplicativo autenticador." };
  if (await needsConfirmation(player.id)) return { confirm: true };
  const parsed = z.email().max(200).safeParse(String(address).trim().toLowerCase());
  if (!parsed.success) return { error: "Confira o e-mail digitado." };
  const error = await sendEmailCode("vincular", player.id, parsed.data);
  return error ? { error } : { ok: true, sentTo: maskEmail(parsed.data) };
}

type FactorInput = { kind: SecondFactor; code: string; /** Só no autenticador. */ token?: string };

/** Confere o primeiro código do fator escolhido e devolve o que guardar. Escolher um apaga o outro. */
async function readFactor(player: Player, input: FactorInput) {
  if (input.kind === "email") {
    const email = await takeEmailCode("vincular", player.id, String(input.code));
    if (!email) return { error: "O código do e-mail não confere ou expirou. Peça outro." };
    // O mesmo e-mail já serve para recuperar a conta, se ainda não houver um.
    if (!player.emailHash) await setRecoveryEmail(player.id, email);
    return { set: { email: seal(email, sessionSecret()), totpSecret: null, lastStep: 0 } };
  }
  const saved = await verifyToken<{ totpSetup?: string; totpFor?: number }>(String(input.token));
  if (!saved?.totpSetup || saved.totpFor !== player.id) return { error: "O QR code expirou. Gere outro." };
  const step = matchTotp(saved.totpSetup, String(input.code));
  if (step == null) return { error: "O código do autenticador não confere. Digite o que está aparecendo agora e veja se a hora do celular está automática." };
  return { set: { totpSecret: seal(saved.totpSetup, sessionSecret()), lastStep: step, email: null } };
}

function passwordError(player: Player, password: string, again: string) {
  if (password !== again) return "As duas senhas não estão iguais.";
  const broken = passwordRules(password, [player.name, player.veknId ?? ""]).filter((r) => !r.ok);
  return broken.length ? `A senha ainda não cumpre: ${broken.map((r) => r.label).join("; ")}.` : null;
}

const notify = (playerId: number, text: string) => securityNotice(playerId, `${text} Se não foi você, saia de todos os aparelhos e avise o organizador.`);

/** Troca de senha ou de segundo fator derruba os outros aparelhos e mantém este. */
async function dropOtherDevices(player: Player) {
  const db = await getDb();
  await db.update(schema.players).set({ sessionVersion: player.sessionVersion + 1 }).where(eq(schema.players.id, player.id));
  await startSession(player.id, true);
}

/** Cria a senha com o segundo fator já confirmado. O código do organizador deixa de valer. */
export async function createPassword(input: { password: string; again: string; factor: FactorInput }): Promise<AccessResult> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  const password = String(input.password);
  const bad = passwordError(player, password, String(input.again));
  if (bad) return { error: bad };
  if (await ownLogin(player.id)) return { error: "Você já tem uma senha. Use a opção de trocar." };
  const factor = await readFactor(player, input.factor);
  if (!factor.set) return { error: factor.error };
  const first = !(await isProtected(player.id));
  const db = await getDb();
  const [saved] = await db
    .insert(schema.passwordLogins)
    .values({ playerId: player.id, passwordHash: await hashPassword(password), ...factor.set })
    .onConflictDoNothing()
    .returning({ id: schema.passwordLogins.playerId });
  if (!saved) return { error: "Você já tem uma senha. Use a opção de trocar." };
  const codes = first ? await protectAccount(player.id) : undefined;
  await notify(player.id, "Senha criada na sua conta.");
  await logAction(player.id, "conta.senha", `criou uma senha com ${FACTOR_NAME[input.factor.kind]}`);
  revalidatePath("/minha-conta/acesso");
  return { ok: true, codes };
}

export async function changePassword(password: string, again: string): Promise<AccessResult> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  const login = await ownLogin(player.id);
  if (!login) return { error: "Crie a senha primeiro." };
  const bad = passwordError(player, String(password), String(again));
  if (bad) return { error: bad };
  if (await checkPassword(String(password), login.passwordHash)) return { error: "Essa já é a sua senha. Escolha outra." };
  const db = await getDb();
  await db
    .update(schema.passwordLogins)
    .set({ passwordHash: await hashPassword(String(password)), updatedAt: new Date() })
    .where(eq(schema.passwordLogins.playerId, player.id));
  await dropOtherDevices(player);
  await notify(player.id, "Sua senha foi trocada.");
  await logAction(player.id, "conta.senha", "trocou a própria senha");
  revalidatePath("/minha-conta/acesso");
  return { ok: true };
}

export async function changeFactor(input: FactorInput): Promise<AccessResult> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  if (!(await ownLogin(player.id))) return { error: "Crie a senha primeiro." };
  const factor = await readFactor(player, input);
  if (!factor.set) return { error: factor.error };
  // O aviso vai para o e-mail antigo: é ele que precisa saber da troca.
  await notify(player.id, `O segundo fator da sua senha agora é ${FACTOR_NAME[input.kind]}.`);
  const db = await getDb();
  await db
    .update(schema.passwordLogins)
    .set({ ...factor.set, updatedAt: new Date() })
    .where(eq(schema.passwordLogins.playerId, player.id));
  await dropOtherDevices(player);
  await logAction(player.id, "conta.senha", `trocou o segundo fator para ${FACTOR_NAME[input.kind]}`);
  revalidatePath("/minha-conta/acesso");
  return { ok: true };
}
