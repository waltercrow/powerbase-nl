"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOrganizer, requirePlayer } from "@/lib/auth";
import { generateAccessCode, hashAccessCode } from "@/lib/codes";
import { sessionSecret } from "@/lib/env";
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
  if (player.veknId) return { error: "Seu VEKN ID já está cadastrado. Para trocar, fale com o organizador." };
  const veknId = readVeknId(formData);
  if (!veknId) return { error: "Informe o VEKN ID." };
  if (veknId === "invalid") return { error: "VEKN ID deve ter só números (5 a 8 dígitos)." };
  if (await veknIdTaken(veknId, player.id)) return { error: "Esse VEKN ID já está em outro jogador." };
  const db = await getDb();
  await db.update(schema.players).set({ veknId }).where(eq(schema.players.id, player.id));
  revalidatePath("/minha-conta");
  return { message: "VEKN ID salvo." };
}
