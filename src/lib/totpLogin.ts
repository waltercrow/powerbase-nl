import "server-only";
import { and, eq, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { sessionSecret } from "./env";
import { unseal } from "./secrets";
import { matchTotp } from "./totp";

type Login = typeof schema.passwordLogins.$inferSelect;

/** O código do autenticador é gasto na mesma instrução que o aceita. */
export async function spendTotp(login: Login, code: string) {
  const step = matchTotp(unseal(login.totpSecret!, sessionSecret()), code);
  if (step == null) return false;
  const db = await getDb();
  const t = schema.passwordLogins;
  const used = await db
    .update(t)
    .set({ lastStep: step })
    .where(and(eq(t.playerId, login.playerId), lt(t.lastStep, step)))
    .returning({ id: t.playerId });
  return used.length > 0;
}
