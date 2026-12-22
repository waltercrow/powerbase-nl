import { datedResultRows } from "@/lib/queries";
import { computeStandings } from "@/lib/ranking";
import { huntCard } from "@/lib/huntCard";
import { currentPlayer } from "@/lib/session";

const vp = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Cartão de caçada da temporada: o top 5 do ano em imagem para o WhatsApp. */
export async function GET(_req: Request, { params }: { params: Promise<{ ano: string }> }) {
  if (!(await currentPlayer())) return new Response("Entre no site para gerar o cartão.", { status: 401 });
  const year = (await params).ano;
  if (!/^\d{4}$/.test(year)) return new Response("Ano inválido.", { status: 400 });
  const rows = (await datedResultRows()).filter((r) => r.date.startsWith(year));
  const st = computeStandings(rows).slice(0, 5);
  const days = new Set(rows.map((r) => r.date)).size;
  return huntCard({
    kicker: "Cartão de caçada",
    title: `Temporada ${year}`,
    subtitle: `${days} ${days === 1 ? "dia de jogo" : "dias de jogo"} até agora`,
    rows: st.length ? st.map((s) => ({ left: `${s.position}º`, mid: s.playerName, right: `${s.gw} GW · ${vp(s.vp)} VP`, gold: s.position === 1 })) : [{ left: "", mid: "A temporada ainda não começou", right: "" }],
    foot: "powerbase-nl.vercel.app/leaderboard",
  });
}
