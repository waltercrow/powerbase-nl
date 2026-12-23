"use server";

import { redirect } from "next/navigation";
import { and, count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { generateAccessCode, hashAccessCode } from "@/lib/codes";
import { sessionSecret } from "@/lib/env";
import { endSession, startSession } from "@/lib/session";
import type { ActionState } from "./state";

export async function loginWithCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const code = String(formData.get("code") ?? "");
  if (code.replace(/[^0-9a-z]/gi, "").length < 10) return { error: "Digite o código completo." };
  const db = await getDb();
  const [player] = await db
    .select()
    .from(schema.players)
    .where(and(eq(schema.players.accessCodeHash, hashAccessCode(code, sessionSecret())), eq(schema.players.active, true)));
  if (!player) return { error: "Código não encontrado. Confira com o organizador." };
  await startSession(player.id, formData.get("remember") === "on");
  // Volta para a página que pediu o login (só caminhos deste site).
  const back = String(formData.get("back") ?? "");
  redirect(/^\/(?!\/)[\w\-/?=&%.]*$/.test(back) ? back.slice(0, 300) : "/meus-jogos");
}

export async function logout() {
  await endSession();
  redirect("/leaderboard");
}

/** Cria o primeiro organizador. Só funciona com SETUP_TOKEN definido e sem nenhum organizador ainda. */
export async function setupFirstOrganizer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const expected = process.env.SETUP_TOKEN;
  if (!expected) return { error: "SETUP_TOKEN não está configurado no servidor." };
  if (String(formData.get("token") ?? "") !== expected) return { error: "Token de configuração incorreto." };

  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.players).where(eq(schema.players.isOrganizer, true));
  if (n > 0) return { error: "Já existe um organizador. Entre com o seu código." };

  const name = String(formData.get("name") ?? "").trim();
  const veknId = String(formData.get("veknId") ?? "").trim() || null;
  if (!name) return { error: "Informe seu nome." };
  if (veknId && !/^\d{5,8}$/.test(veknId)) return { error: "VEKN ID deve ter só números." };

  const code = generateAccessCode();
  const [player] = await db
    .insert(schema.players)
    .values({ name, veknId, isOrganizer: true, accessCodeHash: hashAccessCode(code, sessionSecret()) })
    .returning();
  await startSession(player.id);
  return { message: "Organizador criado e conectado. Guarde seu código para entrar de outros aparelhos.", code };
}
