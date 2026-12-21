import { awardCatalog } from "@/lib/awardCatalog";
import { playerAwardRows, playerDecks, playerHistory } from "@/lib/queries";
import { currentPlayer } from "@/lib/session";

const cell = (v: unknown) => {
  const s = String(v ?? "");
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const line = (...v: unknown[]) => v.map(cell).join(";");

/** Planilha (CSV com ;) com os dias de jogo, os decks e as conquistas do próprio jogador. */
export async function GET() {
  const player = await currentPlayer();
  if (!player) return new Response("Entre na sua conta para baixar os dados.", { status: 401 });
  const [history, decks, awards, catalog] = await Promise.all([
    playerHistory(player.id),
    playerDecks(player.id),
    playerAwardRows(player.id),
    awardCatalog(),
  ]);
  const rows = [
    line("Jogador", player.name),
    line("VEKN ID", player.veknId ?? ""),
    "",
    line("Data", "Local", "Mesas", "VP", "GW", "Deck", "Versão"),
    ...history.map((h) => line(h.date, h.location, h.tables, String(h.vp).replace(".", ","), h.gw, h.deckName ?? "", h.deckVersion ?? "")),
    "",
    line("Deck", "Origem", "Link", "Versões", "Cripta", "Biblioteca", "Lista privada"),
    ...decks.map((d) => line(d.deck.name, d.deck.source, d.deck.sourceUrl ?? "", d.versions.length, d.versions[0].cryptCount, d.versions[0].libraryCount, d.deck.isPrivate ? "sim" : "não")),
    "",
    line("Conquista ou destaque", "Data", "Observação"),
    ...awards.map((a) => line(catalog.get(a.award)?.name ?? a.award, a.date ?? "", a.note)),
  ];
  return new Response("\uFEFF" + rows.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="powerbase-nl-meus-dados.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
