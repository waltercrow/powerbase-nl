"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { needsConfirmation, recordAttempt } from "@/lib/access";
import { logAction } from "@/lib/audit";
import { requireOrganizer } from "@/lib/auth";
import { saveMailAccount, sendVia } from "@/lib/mail";
import type { AccessResult } from "./state";

/** Liga o Gmail do site. Só guarda depois que um e-mail de teste sai de verdade. */
export async function connectSiteMail(address: string, appPassword: string): Promise<AccessResult> {
  const me = await requireOrganizer();
  if (await needsConfirmation(me.id)) return { confirm: true };
  const user = z.email().max(200).safeParse(String(address).trim().toLowerCase());
  if (!user.success) return { error: "Confira o endereço do Gmail." };
  const pass = String(appPassword).replace(/\s/g, "");
  if (!/^[a-z]{16}$/i.test(pass)) return { error: "A senha de app tem 16 letras e é gerada pelo Google. Não é a senha normal do Gmail." };
  const attempt = await recordAttempt(`correio:${me.id}`, 10);
  if (!attempt.allowed) return { error: "Muitas tentativas. Espere 15 minutos." };
  const account = { user: user.data, pass };
  const sent = await sendVia(account, account.user, "O e-mail do Powerbase NL está ligado", "Este é o e-mail de teste. A partir de agora, o site manda por esta conta os códigos de acesso e de recuperação.");
  if (sent === "login") return { error: "O Google recusou. Confira se o endereço é o da conta que gerou a senha de app e copie a senha de novo." };
  if (sent === "falha") return { error: "Não deu para mandar o e-mail de teste agora. Tente de novo em alguns minutos." };
  await saveMailAccount(account);
  await logAction(me.id, "config.email", "ligou o e-mail do site");
  revalidatePath("/", "layout");
  return { ok: true };
}
