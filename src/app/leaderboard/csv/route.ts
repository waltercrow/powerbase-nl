import { parsePeriod } from "@/lib/period";
import { deckRowsForPeriod, resultRowsForPeriod, tiesForPeriod } from "@/lib/queries";
import { computeDeckStandings, computeStandings } from "@/lib/ranking";

const cell = (v: string | number | null) => {
  const s = v === null ? "" : typeof v === "number" ? String(v).replace(".", ",") : v;
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const line = (values: (string | number | null)[]) => values.map(cell).join(";");

/** Exporta a leaderboard (jogadores ou decks) em CSV com ponto e vírgula, que abre direto no Excel em português. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const period = parsePeriod(sp.get("periodo"));
  const minTables = Math.max(0, Number(sp.get("minimo") ?? 0) || 0);
  let lines: string[];
  if (sp.get("aba") === "decks") {
    const decks = computeDeckStandings(await deckRowsForPeriod(period));
    lines = [line(["Posição", "Deck", "Piloto", "Presenças", "Mesas", "GW", "VP", "% GW"])];
    for (const d of decks) lines.push(line([d.position, d.deckName, d.playerName, d.days, d.tables, d.gw, d.vp, Math.round(d.gwRate * 100)]));
  } else {
    const [rows, ties] = await Promise.all([resultRowsForPeriod(period), tiesForPeriod(period)]);
    const standings = computeStandings(rows, minTables);
    lines = [line(["Posição", "Jogador", "VEKN", "Presenças", "Mesas", "GW", "Empates", "VP", "TP", "Média VP", "% GW", "Deck mais jogado"])];
    for (const s of standings)
      lines.push(line([s.position, s.playerName, s.veknId, s.days, s.tables, s.gw, ties.get(s.playerId) ?? 0, s.vp, s.tp, Math.round(s.vpPerTable * 100) / 100, Math.round(s.gwRate * 100), s.topDeck]));
  }
  const name = `powerbase-${sp.get("aba") === "decks" ? "decks" : "leaderboard"}-${period.key}.csv`;
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` },
  });
}
