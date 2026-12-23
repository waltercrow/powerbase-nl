import { and, desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { cryptInfo } from "@/lib/cardInfo";
import { longDate } from "@/lib/dates";
import { playerDecks } from "@/lib/queries";
import { PrintButton } from "../proxies/PrintButton";

export const metadata = { title: "Ficha do deck · Powerbase NL" };

/** Ficha de deck para entregar no torneio: jogador, VEKN ID, evento, cripta e biblioteca, pronta para imprimir. */
export default async function FichaPage({ searchParams }: { searchParams: Promise<{ deck?: string }> }) {
  const player = await requirePlayer();
  const sp = await searchParams;
  const deck = (await playerDecks(player.id)).find((d) => String(d.deck.id) === sp.deck);
  if (!deck) notFound();
  const latest = deck.versions[0];
  const info = await cryptInfo(latest.cards.filter((c) => c.kind === "Crypt").map((c) => c.id));
  const db = await getDb();
  // Próximo torneio em que o jogador está inscrito, para o cabeçalho da ficha.
  const [next] = await db
    .select({ name: schema.gameDays.tournamentName, date: schema.gameDays.date, location: schema.gameDays.location })
    .from(schema.eventSignups)
    .innerJoin(schema.gameDays, eq(schema.gameDays.id, schema.eventSignups.gameDayId))
    .where(and(eq(schema.eventSignups.playerId, player.id), eq(schema.gameDays.kind, "torneio")))
    .orderBy(desc(schema.gameDays.date))
    .limit(1);
  const crypt = latest.cards.filter((c) => c.kind === "Crypt").sort((a, b) => (info.get(b.id)?.capacity ?? 0) - (info.get(a.id)?.capacity ?? 0) || a.name.localeCompare(b.name));
  const library = latest.cards.filter((c) => c.kind === "Library");
  const byType = new Map<string, typeof library>();
  for (const c of library) {
    const t = c.types.join(" / ") || "Outras";
    byType.set(t, [...(byType.get(t) ?? []), c]);
  }
  const sum = (l: { count: number }[]) => l.reduce((s, c) => s + c.count, 0);
  const caps = crypt.flatMap((c) => Array.from({ length: c.count }, () => info.get(c.id)?.capacity ?? 0));
  const avg = caps.length ? (caps.reduce((a, b) => a + b, 0) / caps.length).toFixed(2).replace(".", ",") : "–";

  return (
    <div className="ficha">
      <div className="proxies-head">
        <p className="lb-sub">Ficha de deck no formato de entrega de torneio. Imprima e assine antes de entregar ao organizador.</p>
        <PrintButton />
      </div>
      <header className="ficha-head">
        <h1>Ficha de deck</h1>
        <dl>
          <dt>Jogador</dt>
          <dd>{player.name}</dd>
          <dt>VEKN ID</dt>
          <dd>{player.veknId || "________"}</dd>
          <dt>Evento</dt>
          <dd>{next ? `${next.name} · ${longDate(next.date)}${next.location ? ` · ${next.location}` : ""}` : "________________________"}</dd>
          <dt>Deck</dt>
          <dd>{deck.deck.name}</dd>
        </dl>
      </header>
      <section>
        <h2>Cripta ({sum(crypt)} cartas · capacidade de {Math.min(...caps, 99) === 99 ? "–" : Math.min(...caps)} a {caps.length ? Math.max(...caps) : "–"} · média {avg})</h2>
        <table className="ficha-table">
          <thead>
            <tr><th className="num">Qtd</th><th>Vampiro</th><th className="num">Cap.</th><th>Disciplinas</th><th>Clã</th><th className="num">Grupo</th></tr>
          </thead>
          <tbody>
            {crypt.map((c) => {
              const i = info.get(c.id);
              return (
                <tr key={c.id}>
                  <td className="num">{c.count}</td>
                  <td>{c.name}</td>
                  <td className="num">{i?.capacity ?? ""}</td>
                  <td>{i?.disciplines.join(" ") ?? ""}</td>
                  <td>{i?.clan ?? ""}</td>
                  <td className="num">{i?.group ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section>
        <h2>Biblioteca ({sum(library)} cartas)</h2>
        <div className="ficha-lib">
          {[...byType.entries()].map(([t, list]) => (
            <div key={t}>
              <h3>{t} ({sum(list)})</h3>
              <ul>
                {[...list].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                  <li key={c.id}><b>{c.count}</b> {c.name}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <p className="ficha-sign">Assinatura do jogador: ________________________________ &nbsp; Conferido por: ________________________</p>
    </div>
  );
}
