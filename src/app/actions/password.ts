"use server";

import { revalidatePath } from "next/cache";
import { and, eq, lt } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, schema } from "@/db";
import type { Player } from "@/db/schema";
import { isProtected, needsConfirmation, protectAccount, recordAttempt } from "@/lib/access";
import { logAction } from "@/lib/audit";
import { requirePlayer } from "@/lib/auth";
import { sessionSecret } from "@/lib/env";
import { PASSWORD_MAX, passwordRules } from "@/lib/password";
import { checkPassword, hashPassword, seal, unseal } from "@/lib/secrets";
import { signToken, startSession, verifyToken } from "@/lib/session";
import { matchTotp, newTotpSecret, totpUri } from "@/lib/totp";
import type { AccessResult } from "./state";

const BLOCKED = "Muitas tentativas erradas. Espere 15 minutos, ou entre com a chave de acesso.";
const WRONG = "Usuário, senha ou código do autenticador não conferem.";
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");

/** Confere senha e autenticador. O código é gasto na mesma instrução que o aceita. */
async function verifyBoth(login: typeof schema.passwordLogins.$inferSelect | null, password: string, code: string) {
  const right = await checkPassword(password.slice(0, PASSWORD_MAX), login?.passwordHash ?? null);
  if (!right || !login) return false;
  const step = matchTotp(unseal(login.totpSecret, sessionSecret()), code);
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

/** Entrar com VEKN ID (ou o nome do site), senha e código do autenticador. */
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
  if (!(await verifyBoth(hit?.login ?? null, String(password), String(code)))) return { error: WRONG };
  await Promise.all([network.forgive(), account.forgive()]);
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
  if (!(await verifyBoth(await ownLogin(player.id), String(password), String(code)))) return { error: "Senha ou código não conferem. Se o código já foi usado, espere o próximo." };
  await attempt.forgive();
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

async function readSetup(player: Player, token: string, code: string) {
  const saved = await verifyToken<{ totpSetup?: string; totpFor?: number }>(token);
  if (!saved?.totpSetup || saved.totpFor !== player.id) return { error: "O QR code expirou. Gere outro." };
  const step = matchTotp(saved.totpSetup, code);
  if (step == null) return { error: "O código do autenticador não confere. Digite o que está aparecendo agora e veja se a hora do celular está automática." };
  return { totpSecret: seal(saved.totpSetup, sessionSecret()), lastStep: step };
}

function passwordError(player: Player, password: string, again: string) {
  if (password !== again) return "As duas senhas não estão iguais.";
  const broken = passwordRules(password, [player.name, player.veknId ?? ""]).filter((r) => !r.ok);
  return broken.length ? `A senha ainda não cumpre: ${broken.map((r) => r.label).join("; ")}.` : null;
}

async function notify(playerId: number, text: string) {
  const db = await getDb();
  await db.insert(schema.notifications).values({ playerId, text: `${text} Se não foi você, saia de todos os aparelhos e avise o organizador.`, href: "/minha-conta/acesso" });
}

/** Troca de senha ou de autenticador derruba os outros aparelhos e mantém este. */
async function dropOtherDevices(player: Player) {
  const db = await getDb();
  await db.update(schema.players).set({ sessionVersion: player.sessionVersion + 1 }).where(eq(schema.players.id, player.id));
  await startSession(player.id, true);
}

/** Cria a senha com o autenticador já vinculado. O código do organizador deixa de valer. */
export async function createPassword(input: { password: string; again: string; code: string; token: string }): Promise<AccessResult> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  const password = String(input.password);
  const bad = passwordError(player, password, String(input.again));
  if (bad) return { error: bad };
  const setup = await readSetup(player, String(input.token), String(input.code));
  if (setup.error != null) return { error: setup.error };
  const first = !(await isProtected(player.id));
  const db = await getDb();
  const [saved] = await db
    .insert(schema.passwordLogins)
    .values({ playerId: player.id, passwordHash: await hashPassword(password), totpSecret: setup.totpSecret, lastStep: setup.lastStep })
    .onConflictDoNothing()
    .returning({ id: schema.passwordLogins.playerId });
  if (!saved) return { error: "Você já tem uma senha. Use a opção de trocar." };
  const codes = first ? await protectAccount(player.id) : undefined;
  await notify(player.id, "Senha com autenticador criada na sua conta.");
  await logAction(player.id, "conta.senha", "criou uma senha com autenticador");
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

export async function changeAuthenticator(token: string, code: string): Promise<AccessResult> {
  const player = await requirePlayer();
  if (await needsConfirmation(player.id)) return { confirm: true };
  const setup = await readSetup(player, String(token), String(code));
  if (setup.error != null) return { error: setup.error };
  const db = await getDb();
  const changed = await db
    .update(schema.passwordLogins)
    .set({ totpSecret: setup.totpSecret, lastStep: setup.lastStep, updatedAt: new Date() })
    .where(eq(schema.passwordLogins.playerId, player.id))
    .returning({ id: schema.passwordLogins.playerId });
  if (!changed.length) return { error: "Crie a senha primeiro." };
  await dropOtherDevices(player);
  await notify(player.id, "Seu aplicativo autenticador foi trocado.");
  await logAction(player.id, "conta.senha", "trocou o aplicativo autenticador");
  revalidatePath("/minha-conta/acesso");
  return { ok: true };
}
