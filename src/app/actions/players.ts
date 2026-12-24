"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { requireOrganizer, requirePlayer } from "@/lib/auth";
import { isProtected } from "@/lib/access";
import { generateAccessCode, hashAccessCode } from "@/lib/codes";
import { sessionSecret } from "@/lib/env";
import { dropPhotos, storePhoto } from "@/lib/photoStore";
import { signToken } from "@/lib/session";
import { headers } from "next/headers";
import type { ActionState } from "./state";

function readVeknId(formData: FormData): string | null | "invalid" {
  const raw = String(formData.get("veknId") ?? "").trim();
  if (!raw) return null;
  return /^\d{5,8}$/.test(raw) ? raw : "invalid";
}

async function veknIdTaken(veknId: string, exceptPlayerId?: number) {
  const db = await getDb();
  const where = exceptPlayerId
    ? and(eq(schema.players.veknId, veknId), ne(schema.players.id, exceptPlayerId))
    : eq(schema.players.veknId, veknId);
  const [hit] = await db.select({ id: schema.players.id }).from(schema.players).where(where);
  return Boolean(hit);
}

export async function createPlayer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const name = String(formData.get("name") ?? "").trim();
  const veknId = readVeknId(formData);
  if (!name) return { error: "Informe o nome do jogador." };
  if (veknId === "invalid") return { error: "VEKN ID deve ter só números (5 a 8 dígitos)." };
  if (veknId && (await veknIdTaken(veknId))) return { error: "Esse VEKN ID já está cadastrado." };

  const code = generateAccessCode();
  const db = await getDb();
  await db.insert(schema.players).values({
    name,
    veknId,
    isOrganizer: formData.get("isOrganizer") === "on",
    accessCodeHash: hashAccessCode(code, sessionSecret()),
  });
  revalidatePath("/organizador/jogadores");
  revalidatePath("/jogadores");
  await logAction(me.id, "jogador.criar", `cadastrou ${name}${veknId ? ` (VEKN ${veknId})` : ""}`);
  return { message: `${name} cadastrado.`, code };
}

export async function updatePlayer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const organizer = await requireOrganizer();
  const id = Number(formData.get("id"));
  const name = String(formData.get("name") ?? "").trim();
  const veknId = readVeknId(formData);
  if (!name) return { error: "Informe o nome do jogador." };
  if (veknId === "invalid") return { error: "VEKN ID deve ter só números (5 a 8 dígitos)." };
  if (veknId && (await veknIdTaken(veknId, id))) return { error: "Esse VEKN ID já está em outro jogador." };
  const isOrganizer = formData.get("isOrganizer") === "on";
  const active = formData.get("active") === "on";
  if (id === organizer.id && (!isOrganizer || !active)) {
    return { error: "Você não pode tirar seu próprio acesso de organizador." };
  }
  const db = await getDb();
  const [before] = await db.select().from(schema.players).where(eq(schema.players.id, id));
  await db.update(schema.players).set({ name, veknId, isOrganizer, active }).where(eq(schema.players.id, id));
  if (before) {
    const changes = [
      before.name !== name && `nome para ${name}`,
      (before.veknId ?? "") !== (veknId ?? "") && `VEKN ID para ${veknId ?? "vazio"}`,
      before.isOrganizer !== isOrganizer && (isOrganizer ? "deu acesso de organizador" : "tirou o acesso de organizador"),
      before.active !== active && (active ? "reativou" : "desativou"),
    ].filter(Boolean);
    if (changes.length) await logAction(organizer.id, "jogador.editar", `${before.name}: ${changes.join(", ")}`);
  }
  revalidatePath("/organizador/jogadores");
  return { message: "Salvo." };
}

export async function regenerateCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  if (await isProtected(id)) return { error: "Esse jogador já entra com a chave ou a senha dele, mais seguras que um código fixo. Se ele perdeu tudo, gere um link de acesso." };
  const code = generateAccessCode();
  const db = await getDb();
  await db
    .update(schema.players)
    .set({ accessCodeHash: hashAccessCode(code, sessionSecret()) })
    .where(eq(schema.players.id, id));
  const [p] = await db.select({ name: schema.players.name }).from(schema.players).where(eq(schema.players.id, id));
  await logAction(me.id, "jogador.codigo", `gerou um novo código de acesso para ${p?.name ?? id}`);
  return { message: "Novo código gerado. O anterior deixou de valer.", code };
}

const MAX_PHOTO_BYTES = 300_000;

/** Salva a foto do próprio jogador. Chega como JPEG em base64, já recortado e reduzido no navegador. */
export async function setOwnPhoto(base64: string): Promise<ActionState> {
  const player = await requirePlayer();
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length < 100 || bytes.length > MAX_PHOTO_BYTES) return { error: "Foto inválida ou grande demais." };
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return { error: "Formato de imagem não reconhecido." };
  const db = await getDb();
  const [old] = await db.select({ blobPath: schema.playerPhotos.blobPath }).from(schema.playerPhotos).where(eq(schema.playerPhotos.playerId, player.id));
  const photo = { ...(await storePhoto(bytes, "fotos")), updatedAt: new Date() };
  await db
    .insert(schema.playerPhotos)
    .values({ playerId: player.id, ...photo })
    .onConflictDoUpdate({ target: schema.playerPhotos.playerId, set: photo });
  await dropPhotos([old?.blobPath]);
  revalidatePath("/", "layout");
  return { message: "Foto atualizada." };
}

export async function removeOwnPhoto(): Promise<ActionState> {
  const player = await requirePlayer();
  const db = await getDb();
  const gone = await db.delete(schema.playerPhotos).where(eq(schema.playerPhotos.playerId, player.id)).returning({ blobPath: schema.playerPhotos.blobPath });
  await dropPhotos(gone.map((g) => g.blobPath));
  revalidatePath("/", "layout");
  return { message: "Foto removida." };
}


/** Organizador gera um link de acesso de uso fácil (vale 7 dias). Não muda o código do jogador. */
export async function makeLoginLink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [p] = await db.select().from(schema.players).where(eq(schema.players.id, id));
  if (!p || !p.active) return { error: "Jogador não encontrado ou inativo." };
  await logAction(me.id, "jogador.link", `gerou um link de acesso para ${p.name}`);
  const token = await signToken({ login: p.id, sv: p.sessionVersion }, 60 * 60 * 24 * 7);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return { message: `Link de ${p.name}, vale por 7 dias. Mande pelo WhatsApp.`, link: `${proto}://${host}/entrar/link?t=${token}` };
}

/** Desconecta o jogador de todos os aparelhos (ex.: celular perdido). O código continua o mesmo. */
export async function logoutEverywhere(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [p] = await db.select().from(schema.players).where(eq(schema.players.id, id));
  if (!p) return { error: "Jogador não encontrado." };
  await db.update(schema.players).set({ sessionVersion: p.sessionVersion + 1 }).where(eq(schema.players.id, id));
  await logAction(me.id, "jogador.desconectar", `desconectou ${p.name} de todos os aparelhos`);
  return { message: `${p.name} foi desconectado de todos os aparelhos. Para entrar de novo, usa o código ou um link novo.` };
}

/** Apaga um jogador cadastrado por engano, com tudo o que for dele. A justificativa fica no registro de ações. */
export async function deletePlayer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!id || id === me.id) return { error: "Você não pode apagar a sua própria conta por aqui." };
  if (reason.length < 5) return { error: "Escreva a justificativa (ela fica no registro de ações)." };
  if (formData.get("confirm") !== "on") return { error: "Marque a confirmação para apagar." };
  const db = await getDb();
  const [p] = await db.select({ name: schema.players.name, veknId: schema.players.veknId }).from(schema.players).where(eq(schema.players.id, id));
  if (!p) return { error: "Jogador não encontrado." };
  const played = await db.select({ id: schema.results.id }).from(schema.results).where(eq(schema.results.playerId, id));
  await db.delete(schema.players).where(eq(schema.players.id, id));
  await logAction(
    me.id,
    "jogador.apagar",
    `apagou o cadastro de ${p.name}${p.veknId ? ` (VEKN ${p.veknId})` : ""}${played.length ? ` e ${played.length === 1 ? "1 resultado" : `${played.length} resultados`}` : ""}. Justificativa: ${reason}`,
  );
  revalidatePath("/organizador/jogadores");
  revalidatePath("/", "layout");
  return { message: `${p.name} foi apagado.` };
}
