import { searchCards } from "@/lib/cardInfo";
import { currentPlayer } from "@/lib/session";

/** Busca de cartas para escolher a capa do perfil. */
export async function GET(req: Request) {
  if (!(await currentPlayer())) return Response.json([], { status: 401 });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return Response.json(await searchCards(q.slice(0, 60)), { headers: { "Cache-Control": "private, max-age=3600" } });
}
