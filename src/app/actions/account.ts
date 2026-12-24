"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, isNull, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { cardByName, cryptInfo } from "@/lib/cardInfo";
import { CLANS } from "@/lib/clans";
import { logAction } from "@/lib/audit";
import { notifyOrganizers } from "@/lib/notify";
import { hasPasskey } from "@/lib/access";
import { endSession } from "@/lib/session";
import { hashAccessCode, normalizeAccessCode } from "@/lib/codes";
import { sessionSecret } from "@/lib/env";
import type { ActionState } from "./state";

/** Nome, frase, clã favorito, conquista em destaque e carta de capa. */
export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 40) return { error: "O nome precisa ter de 2 a 40 letras." };
  const bio = String(formData.get("bio") ?? "").trim().slice(0, 120);
  const clan = String(formData.get("clan") ?? "");
  const favoriteClan = CLANS.some((c) => c.name === clan) ? clan : null;
  const picked = [...new Set(formData.getAll("featuredAward").map(String).filter(Boolean))].slice(0, 3);
  const coverName = String(formData.get("cover") ?? "").trim().slice(0, 80);

  const db = await getDb();
  let coverCardImg: string | null = player.coverCardImg;
  if (coverName !== (player.coverCardName ?? "")) {
    coverCardImg = null;
    if (coverName) {
      // Procura a carta nas listas do playgroup para achar o id e buscar a arte.
      const versions = await db.select({ cards: schema.deckVersions.cards }).from(schema.deckVersions);
      const hit = versions.flatMap((v) => v.cards).find((c) => c.name.toLowerCase() === coverName.toLowerCase());
      if (hit) coverCardImg = (await cryptInfo([hit.id])).get(hit.id)?.img || null;
      if (!coverCardImg) coverCardImg = (await cardByName(coverName))?.img ?? null;
      if (!coverCardImg) return { error: `Não achei a carta "${coverName}". Escolha pela busca.` };
    }
  }
  for (const key of picked) {
    if (key.startsWith("auto:")) continue;
    const [own] = await db
      .select({ id: schema.playerAwards.id })
      .from(schema.playerAwards)
      .where(and(eq(schema.playerAwards.playerId, player.id), eq(schema.playerAwards.award, key)));
    if (!own) return { error: "Escolha conquistas que você já tem." };
  }
  // Brasão: até 3 conquistas, guardadas em ordem separadas por vírgula.
  const featuredAward = picked.join(",") || null;
  await db
    .update(schema.players)
    .set({ name, bio, favoriteClan, featuredAward, coverCardName: coverName || null, coverCardImg })
    .where(eq(schema.players.id, player.id));
  revalidatePath("/", "layout");
  return { message: "Perfil salvo." };
}

/** Preferências: decks novos privados, histórico no perfil e meta do ano. */
export async function updatePreferences(formData: FormData) {
  const player = await requirePlayer();
  const goal = Number(formData.get("yearGoal"));
  const db = await getDb();
  await db
    .update(schema.players)
    .set({
      newDecksPrivate: formData.get("newDecksPrivate") === "on",
      showHistory: formData.get("showHistory") === "on",
      yearGoal: Number.isInteger(goal) && goal > 0 && goal <= 60 ? goal : null,
    })
    .where(eq(schema.players.id, player.id));
  revalidatePath("/", "layout");
  redirect("/minha-conta?ok=preferencias#preferencias");
}

/** Marca todos os avisos como lidos. */
export async function markNotificationsRead() {
  const player = await requirePlayer();
  const db = await getDb();
  await db
    .update(schema.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(schema.notifications.playerId, player.id), isNull(schema.notifications.readAt)));
  revalidatePath("/", "layout");
}

/** Mensagem ou sugestão para o organizador. Chega no sininho dele. */
export async function messageOrganizer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const text = String(formData.get("text") ?? "").trim().slice(0, 500);
  if (text.length < 3) return { error: "Escreva a mensagem." };
  await notifyOrganizers(`Mensagem de ${player.name}: “${text}”`, `/jogadores/${player.id}`);
  return { message: "Mensagem enviada ao organizador." };
}

/** Report de bug para o organizador: vira aviso para ele e fica no registro de ações. */
export async function reportBug(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const text = String(formData.get("text") ?? "").trim().slice(0, 1000);
  const where = String(formData.get("where") ?? "").trim().slice(0, 120);
  if (text.length < 5) return { error: "Conte o que aconteceu." };
  const device = (await headers()).get("user-agent")?.slice(0, 160) ?? "";
  const summary = `reportou um problema${where ? ` em "${where}"` : ""}: ${text}${device ? ` [aparelho: ${device}]` : ""}`;
  await logAction(player.id, "bug.reportar", summary);
  await notifyOrganizers(`Problema reportado por ${player.name}${where ? ` (${where})` : ""}: “${text.slice(0, 200)}”`, "/organizador/registro?tipo=bug");
  return { message: "Obrigado! O organizador recebeu o report." };
}

/**
 * O próprio jogador troca o código de acesso (a "senha" de entrar) por um que ele escolhe.
 * O login é só pelo código, então ele precisa ser único e difícil de adivinhar.
 */
export async function changeOwnCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  if (await hasPasskey(player.id)) return { error: "Sua conta usa chave de acesso. Para emergências, use os códigos de recuperação." };
  const raw = String(formData.get("code") ?? "");
  const again = String(formData.get("again") ?? "");
  const code = normalizeAccessCode(raw);
  if (code !== normalizeAccessCode(again)) return { error: "Os dois campos não estão iguais." };
  if (code.length < 10) return { error: "Use pelo menos 10 letras e números." };
  if (!/[A-Z]/.test(code) || !/[0-9]/.test(code)) return { error: "Misture letras e números." };
  if (/^(.)\1+$/.test(code) || /^(0123|1234|ABCD|QWER|SENHA|POWERBASE)/.test(code)) return { error: "Esse código é fácil de adivinhar. Escolha outro." };
  const hash = hashAccessCode(code, sessionSecret());
  const db = await getDb();
  const [taken] = await db
    .select({ id: schema.players.id })
    .from(schema.players)
    .where(and(eq(schema.players.accessCodeHash, hash), ne(schema.players.id, player.id)));
  if (taken) return { error: "Esse código não pode ser usado. Escolha outro." };
  await db.update(schema.players).set({ accessCodeHash: hash }).where(eq(schema.players.id, player.id));
  await logAction(player.id, "conta.codigo", "trocou o próprio código de acesso");
  return { message: "Código trocado. Da próxima vez, entre com ele." };
}

/** Desconecta todos os aparelhos, inclusive este. */
export async function logoutEverywhere() {
  const player = await requirePlayer();
  const db = await getDb();
  await db
    .update(schema.players)
    .set({ sessionVersion: player.sessionVersion + 1 })
    .where(eq(schema.players.id, player.id));
  await endSession();
  redirect("/entrar");
}

/**
 * Pede a exclusão da conta: o jogador sai de todos os aparelhos e, se não entrar
 * de novo em 30 dias, a conta é excluída. Entrar de novo cancela o pedido.
 */
export async function requestDeletion(formData: FormData) {
  const player = await requirePlayer();
  const cancel = formData.get("cancel") === "1";
  const db = await getDb();
  if (cancel) {
    await db.update(schema.players).set({ deletionRequestedAt: null }).where(eq(schema.players.id, player.id));
    await logAction(player.id, "conta.exclusao", "cancelou o pedido de exclusão da conta");
    redirect("/minha-conta#dados");
  }
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "EXCLUIR") redirect("/minha-conta?exclusao=confirmar#dados");
  await db
    .update(schema.players)
    .set({ deletionRequestedAt: new Date(), sessionVersion: player.sessionVersion + 1 })
    .where(eq(schema.players.id, player.id));
  await logAction(player.id, "conta.exclusao", "pediu a exclusão da conta");
  await notifyOrganizers(`${player.name} pediu para excluir a conta. Se não entrar de novo em 30 dias, a conta é excluída.`, "/organizador/jogadores");
  await endSession();
  redirect("/entrar?erro=exclusao");
}
