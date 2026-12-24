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
  const [row] = await db
    .select({ recovery: schema.players.email, factor: schema.passwordLogins.email })
    .from(schema.players)
    .leftJoin(schema.passwordLogins, eq(schema.passwordLogins.playerId, schema.players.id))
    .where(eq(schema.players.id, playerId));
  const emails = new Set([row?.recovery, row?.factor].filter((e) => e != null).map((e) => unseal(e, sessionSecret())));
  for (const email of emails) after(() => sendMail(email, "Mudança no acesso à sua conta do Powerbase NL", text));
}
