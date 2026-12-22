import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { seasonView } from "@/lib/championships";
import { MONTHS, capitalize, todayIso } from "@/lib/dates";
import { parsePeriod } from "@/lib/period";
import { datedResultRows, deckRowsForPeriod, photoVersions } from "@/lib/queries";
import { computeDeckStandings, computeStandings } from "@/lib/ranking";
import { FIRST_SEASON } from "@/lib/season";

/** Panteão (campeões de cada temporada) e Deck do mês (o deck que mais venceu em cada mês do ano). */
export async function Pantheon({ year, showChampionships = false }: { year: number; showChampionships?: boolean }) {
  const today = todayIso();
  const [rows, deckRows] = await Promise.all([datedResultRows(), deckRowsForPeriod(parsePeriod("tudo"))]);
  const years = [...new Set(rows.map((r) => Number(r.date.slice(0, 4))))].filter((y) => y >= FIRST_SEASON).sort((a, b) => b - a);
  const halls = await Promise.all(
    years.map(async (y) => {
      const st = computeStandings(rows.filter((r) => r.date.startsWith(String(y))));
      const deck = computeDeckStandings(deckRows.filter((d) => String(d.date).startsWith(String(y))))[0];
      const champs = showChampionships ? (await seasonView(y)).filter((c) => c.kind !== "pontos" && c.winner) : [];
      return { y, top: st[0], deck, champs, done: today > `${y}-12-31` };
    }),
  );
  const months = MONTHS.map((m, i) => {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    const best = computeDeckStandings(deckRows.filter((d) => String(d.date).startsWith(key)))[0];
    return { m, key, best, future: key > today.slice(0, 7) };
  });
  const photos = await photoVersions([...halls.flatMap((h) => (h.top ? [h.top.playerId] : [])), ...halls.flatMap((h) => h.champs.map((c) => c.winner!.playerId))]);

  return (
    <div className="ph">
      <section>
        <h2 className="ph-title">Panteão</h2>
        {halls.length === 0 ? (
          <div className="lb-empty">O Panteão recebe o primeiro nome no fim da temporada {FIRST_SEASON}.</div>
        ) : (
          <div className="ph-years">
            {halls.map((h) => (
              <article key={h.y} className="card ph-year">
                <h3>{h.y}</h3>
                {h.top && (
                  <p className="ph-main">
                    <Avatar playerId={h.top.playerId} name={h.top.playerName} version={photos.get(h.top.playerId)} size={48} />
                    <span>
                      <small>{h.done ? "Matusalém do Ano" : "Líder até agora"}</small>
                      <Link href={`/jogadores/${h.top.playerId}?periodo=${h.y}`}>{h.top.playerName}</Link>
                      <em>{h.top.gw} GW · {h.top.vp.toLocaleString("pt-BR")} VP</em>
                    </span>
                  </p>
                )}
                {h.champs.length > 0 && (
                  <ul className="ph-champs">
                    {h.champs.map((c) => (
                      <li key={c.id}>
                        <span>{c.name}</span>
                        <Link href={`/jogadores/${c.winner!.playerId}`}>{c.winner!.name}</Link>
                      </li>
                    ))}
                  </ul>
                )}
                {h.deck && (
                  <p className="ph-deck">
                    <small>Deck do ano</small> {h.deck.deckName} <span className="faint">de {h.deck.playerName} · {h.deck.gw} GW</span>
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="ph-title">Deck do mês · {year}</h2>
        <ol className="ph-months">
          {months.map((x) => (
            <li key={x.key} className={x.best ? "has" : x.future ? "future" : ""}>
              <small>{capitalize(x.m)}</small>
              {x.best ? (
                <>
                  <b>{x.best.deckName}</b>
                  <span>
                    <Link href={`/jogadores/${x.best.playerId}?periodo=${x.key}`}>{x.best.playerName}</Link> · {x.best.gw} GW em {x.best.tables} mesas
                  </span>
                </>
              ) : (
                <span className="faint">{x.future ? "Ainda não chegou" : "Nenhum deck informado"}</span>
              )}
            </li>
          ))}
        </ol>
        <p className="lb-foot">Deck do mês: o que mais venceu (GW, depois VP) entre os decks informados em Meus jogos.</p>
      </section>
    </div>
  );
}
