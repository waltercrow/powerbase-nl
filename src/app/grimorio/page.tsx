import Link from "next/link";
import { requirePlayer } from "@/lib/auth";
import { cardInGroup, completeNames, grimoireCard } from "@/lib/grimoire";
import { MARKET_NAME } from "@/lib/market";

export const metadata = { title: "Grimório · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Grimório: busca de cartas com o texto, quem do grupo tem para trocar, quem procura e os decks que usam. */
export default async function GrimorioPage({ searchParams }: { searchParams: Promise<{ q?: string; carta?: string }> }) {
  const me = await requirePlayer();
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 60);
  const names = sp.carta ? [] : await completeNames(q);
  const pick = sp.carta ?? (names.length === 1 ? names[0] : names.find((n) => n.toLowerCase() === q.trim().toLowerCase()));
  const card = pick ? await grimoireCard(pick) : null;
  const group = card ? await cardInGroup(card.name) : null;

  return (
    <div className="gr">
      <h1>Grimório</h1>
      <p className="muted">Procure qualquer carta de V:TES: o texto, quem do playgroup tem sobrando para trocar, quem procura e os decks do grupo que usam.</p>
      <form className="gr-search" action="/grimorio" role="search">
        <input name="q" defaultValue={q || card?.name || ""} placeholder="Nome da carta, em inglês (ex.: Govern the Unaligned)" autoFocus={!card} minLength={2} />
        <button type="submit">Procurar</button>
      </form>

      {!card && q.length >= 2 && (
        names.length ? (
          <ul className="gr-list">
            {names.map((n) => (
              <li key={n}>
                <Link href={`/grimorio?carta=${encodeURIComponent(n)}`}>{n}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card">Nenhuma carta encontrada com &quot;{q}&quot;. A busca é pelo nome em inglês.</p>
        )
      )}

      {card && group && (
        <div className="gr-card">
          {card.img && <img src={card.img} alt={card.name} width={300} height={418} loading="lazy" />}
          <div>
            <h2>{card.name}</h2>
            <p className="muted">
              {[card.types.join(" / "), card.clans.join(", "), card.capacity != null ? `capacidade ${card.capacity}` : "", card.disciplines.join(" ")].filter(Boolean).join(" · ")}
            </p>
            {card.text && <p className="gr-text">{card.text}</p>}

            <section className="gr-sec gr-rulings">
              <h3>Rulings oficiais ({card.rulings.length})</h3>
              {card.rulings.length ? (
                <ul>
                  {card.rulings.map((r, i) => (
                    <li key={i}>
                      {r.text}
                      {r.refs.length > 0 && (
                        <small className="faint">
                          {" "}
                          {r.refs.map((ref, j) => (ref.url ? <a key={j} href={ref.url} target="_blank" rel="noreferrer">{ref.label} </a> : <span key={j}>{ref.label} </span>))}
                        </small>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="faint">Nenhuma decisão oficial registrada para esta carta.</p>
              )}
            </section>

            <section className="gr-sec">
              <h3>Quem tem para trocar</h3>
              {group.have.length ? (
                <ul>
                  {group.have.map((h) => (
                    <li key={`${h.playerId}-${h.cardName}`}>
                      <Link href={`/jogadores/${h.playerId}`}>{h.playerName}</Link> <span className="faint">· {h.count} {h.count === 1 ? "cópia" : "cópias"}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="faint">Ninguém marcou esta carta como sobrando.</p>
              )}
              <p className="faint">
                Para pedir emprestado ou trocar, use o <Link href="/market-square">{MARKET_NAME}</Link>.
              </p>
            </section>

            {group.want.length > 0 && (
              <section className="gr-sec">
                <h3>Quem procura</h3>
                <ul>
                  {group.want.map((w, i) => (
                    <li key={i}>
                      <Link href={`/jogadores/${w.playerId}`}>{w.playerName}</Link> <span className="faint">· {w.count}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="gr-sec">
              <h3>Decks do grupo que usam</h3>
              {group.using.length ? (
                <ul>
                  {group.using.map((d) =>
                    d.isPrivate && d.playerId !== me.id && !me.isOrganizer ? (
                      <li key={d.id} className="faint">Um deck com lista privada</li>
                    ) : (
                      <li key={d.id}>
                        <Link href={`/jogadores/${d.playerId}?deck=${d.versionId}`}>{d.name}</Link> <span className="faint">de {d.playerName} · {d.copies}×</span>
                      </li>
                    ),
                  )}
                </ul>
              ) : (
                <p className="faint">Nenhum deck do grupo usa esta carta.</p>
              )}
            </section>
          </div>
        </div>
      )}
      {pick && !card && <p className="card">Não consegui buscar os dados da carta agora. Tente de novo em instantes.</p>}
    </div>
  );
}
