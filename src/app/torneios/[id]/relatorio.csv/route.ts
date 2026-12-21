import { currentPlayer } from "@/lib/session";
import { tournamentCsv } from "@/lib/tournament";
import { loadTournament } from "@/lib/tournamentData";

/** Relatório do torneio em CSV, para o organizador mandar para a VEKN. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentPlayer();
  if (!me?.isOrganizer) return new Response("Só o organizador baixa o relatório do torneio.", { status: 403 });
  const t = await loadTournament(Number((await params).id));
  if (!t) return new Response("Torneio não encontrado.", { status: 404 });
  const { day, standings, people } = t;
  const csv = tournamentCsv(
    { name: day.tournamentName, veknEventId: day.veknEventId, date: day.date, location: day.location, rounds: day.plannedRounds, finalRound: day.finalRound },
    standings,
    people,
  );
  const slug = day.tournamentName.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "torneio";
  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-${day.date}-relatorio-vekn.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
