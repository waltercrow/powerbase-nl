import "server-only";
import { redirect } from "next/navigation";
import { isProtected } from "./access";
import { currentPlayer } from "./session";

export async function requirePlayer() {
  const player = await currentPlayer();
  if (!player) redirect("/entrar");
  return player;
}

export async function requireOrganizer() {
  const player = await requirePlayer();
  if (!player.isOrganizer) redirect("/leaderboard");
  // Quem gerencia o grupo abre a conta de qualquer jogador, então precisa de dois fatores na própria.
  if (!(await isProtected(player.id))) redirect("/minha-conta/acesso?motivo=organizador");
  return player;
}
