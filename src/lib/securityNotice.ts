import "server-only";
import { after } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { sessionSecret } from "./env";
import { sendMail } from "./mail";
import { unseal } from "./secrets";

/** Avisa o jogador de uma mudança no acesso: no sininho e, para quem cadastrou, por e-mail. */
export async function securityNotice(playerId: number, text: string) {
  const db = await getDb();
  await db.insert(schema.notifications).values({ playerId, text, href: "/minha-conta/acesso" });
  const [login] = await db.select({ email: schema.passwordLogins.email }).from(schema.passwordLogins).where(eq(schema.passwordLogins.playerId, playerId));
  if (!login?.email) return;
  const email = unseal(login.email, sessionSecret());
  after(() => sendMail(email, "Mudança no acesso à sua conta do Powerbase NL", text));
}
