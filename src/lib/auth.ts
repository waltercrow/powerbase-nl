import "server-only";
import { redirect } from "next/navigation";
import { currentPlayer } from "./session";

export async function requirePlayer() {
  const player = await currentPlayer();
  if (!player) redirect("/entrar");
  return player;
}

export async function requireOrganizer() {
  const player = await requirePlayer();
  if (!player.isOrganizer) redirect("/leaderboard");
  return player;
}
