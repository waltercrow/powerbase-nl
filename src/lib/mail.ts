import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { getDb, schema } from "@/db";
import { sessionSecret } from "./env";
import { seal, unseal } from "./secrets";

export type MailAccount = { user: string; pass: string };

const KEY = "mailAccount";

/** Conta que manda os e-mails: a ligada pelo organizador no site ou, na falta dela, a das variáveis de ambiente. */
export const mailAccount = cache(async (): Promise<MailAccount | null> => {
  const db = await getDb();
  const [row] = await db.select({ value: schema.appSettings.value }).from(schema.appSettings).where(eq(schema.appSettings.key, KEY));
  if (row) {
    try {
      return JSON.parse(unseal(row.value, sessionSecret())) as MailAccount;
    } catch {
      // SESSION_SECRET mudou: a senha guardada não abre mais e precisa ser ligada de novo.
      console.error("A conta de e-mail guardada não abre com o SESSION_SECRET atual. Ligue de novo.");
    }
  }
  const { SMTP_USER: user, SMTP_PASS: pass } = process.env;
  return user && pass ? { user, pass } : null;
});

export async function mailEnabled() {
  return (await mailAccount()) != null;
}

/** Guarda a conta cifrada. Quem chama já testou o envio. */
export async function saveMailAccount(account: MailAccount) {
  const value = seal(JSON.stringify(account), sessionSecret());
  const db = await getDb();
  await db
    .insert(schema.appSettings)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value, updatedAt: new Date() } });
}

/** Envia por uma conta e diz o que deu errado: `login` é endereço ou senha de app recusados. */
export async function sendVia(account: MailAccount, to: string, subject: string, text: string): Promise<"ok" | "login" | "falha"> {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  try {
    await nodemailer
      .createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: port !== 465 && host !== "localhost",
        // O Google mostra a senha de app em grupos de 4 letras; com ou sem espaços, vale igual.
        auth: { user: account.user, pass: account.pass.replace(/\s/g, "") },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      })
      .sendMail({ from: { name: "Powerbase NL", address: account.user }, to, subject, text });
    return "ok";
  } catch (e) {
    console.error("Falha ao enviar e-mail:", e instanceof Error ? e.message : e);
    return (e as { code?: string }).code === "EAUTH" ? "login" : "falha";
  }
}

export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  const account = await mailAccount();
  return account != null && (await sendVia(account, to, subject, text)) === "ok";
}
