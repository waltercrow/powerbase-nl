import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { currentPlayer } from "@/lib/session";
import { Learn } from "./Learn";

export const metadata = { title: "Aprender · Powerbase NL" };

export default async function AprenderPage() {
  const player = await currentPlayer();
  let done: string[] = [];
  let hasNeofito = false;
  if (player) {
    const db = await getDb();
    done = (await db.select({ unit: schema.learnProgress.unit }).from(schema.learnProgress).where(eq(schema.learnProgress.playerId, player.id))).map((r) => r.unit);
    hasNeofito = (
      await db
        .select({ id: schema.playerAwards.id })
        .from(schema.playerAwards)
        .where(and(eq(schema.playerAwards.playerId, player.id), eq(schema.playerAwards.award, "neofito")))
    ).length > 0;
  }
  return <Learn loggedIn={Boolean(player)} initialDone={done} hasNeofito={hasNeofito} playerId={player?.id} />;
}
