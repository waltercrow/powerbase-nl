import "server-only";
import nodemailer from "nodemailer";

/** O envio usa uma conta de e-mail do próprio playgroup (Gmail com senha de app). Sem ela, o site só oferece o autenticador. */
export function mailEnabled() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  if (!mailEnabled()) return false;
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
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS!.replace(/\s/g, "") },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      })
      .sendMail({ from: { name: "Powerbase NL", address: process.env.SMTP_USER! }, to, subject, text });
    return true;
  } catch (e) {
    console.error("Falha ao enviar e-mail:", e instanceof Error ? e.message : e);
    return false;
  }
}
