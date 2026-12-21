"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOrganizer, requirePlayer } from "@/lib/auth";
import { generateAccessCode, hashAccessCode } from "@/lib/codes";
import { sessionSecret } from "@/lib/env";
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
  await requireOrganizer();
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
  await db.update(schema.players).set({ name, veknId, isOrganizer, active }).where(eq(schema.players.id, id));
  revalidatePath("/organizador/jogadores");
  return { message: "Salvo." };
}

export async function regenerateCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const code = generateAccessCode();
  const db = await getDb();
  await db
    .update(schema.players)
    .set({ accessCodeHash: hashAccessCode(code, sessionSecret()) })
    .where(eq(schema.players.id, id));
  return { message: "Novo código gerado. O anterior deixou de valer.", code };
}

/** O próprio jogador informa o VEKN ID, se ainda não tiver um cadastrado. */
export async function setOwnVeknId(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  if (player.veknId) return { error: "Seu VEKN ID já está cadastrado." };
  const veknId = readVeknId(formData);
  if (!veknId) return { error: "Informe o VEKN ID." };
  if (veknId === "invalid") return { error: "VEKN ID deve ter só números (5 a 8 dígitos)." };
  if (await veknIdTaken(veknId, player.id)) return { error: "Esse VEKN ID já está em outro jogador." };
  const db = await getDb();
  await db.update(schema.players).set({ veknId }).where(eq(schema.players.id, player.id));
  revalidatePath("/minha-conta");
  return { message: "VEKN ID salvo." };
}

const MAX_PHOTO_BYTES = 300_000;

/** Salva a foto do próprio jogador. Chega como JPEG em base64, já recortado e reduzido no navegador. */
export async function setOwnPhoto(base64: string): Promise<ActionState> {
  const player = await requirePlayer();
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length < 100 || bytes.length > MAX_PHOTO_BYTES) return { error: "Foto inválida ou grande demais." };
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return { error: "Formato de imagem não reconhecido." };
  const db = await getDb();
  const data = bytes.toString("base64");
  await db
    .insert(schema.playerPhotos)
    .values({ playerId: player.id, data, updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.playerPhotos.playerId, set: { data, updatedAt: new Date() } });
  revalidatePath("/", "layout");
  return { message: "Foto atualizada." };
}

export async function removeOwnPhoto(): Promise<ActionState> {
  const player = await requirePlayer();
  const db = await getDb();
  await db.delete(schema.playerPhotos).where(eq(schema.playerPhotos.playerId, player.id));
  revalidatePath("/", "layout");
  return { message: "Foto removida." };
}


/** Organizador gera um link de acesso de uso fácil (vale 7 dias). Não muda o código do jogador. */
export async function makeLoginLink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [p] = await db.select().from(schema.players).where(eq(schema.players.id, id));
  if (!p || !p.active) return { error: "Jogador não encontrado ou inativo." };
  const token = await signToken({ login: p.id, sv: p.sessionVersion }, 60 * 60 * 24 * 7);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return { message: `Link de ${p.name}, vale por 7 dias. Mande pelo WhatsApp.`, link: `${proto}://${host}/entrar/link?t=${token}` };
}

/** Desconecta o jogador de todos os aparelhos (ex.: celular perdido). O código continua o mesmo. */
export async function logoutEverywhere(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [p] = await db.select().from(schema.players).where(eq(schema.players.id, id));
  if (!p) return { error: "Jogador não encontrado." };
  await db.update(schema.players).set({ sessionVersion: p.sessionVersion + 1 }).where(eq(schema.players.id, id));
  return { message: `${p.name} foi desconectado de todos os aparelhos. Para entrar de novo, usa o código ou um link novo.` };
}
