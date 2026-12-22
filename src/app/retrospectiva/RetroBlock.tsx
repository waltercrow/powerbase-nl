import Link from "next/link";
import { deleteMoment, saveMoment } from "@/app/actions/retro";
import { ActionForm } from "@/components/ActionForm";
import { ImageField } from "@/components/ImageField";
import { MONTHS, shortDate } from "@/lib/dates";
import type { loadRetroBlock } from "@/lib/retroData";

type Data = Awaited<ReturnType<typeof loadRetroBlock>>;

/** Bloco da retrospectiva: Números do ano, Momentos, Galeria, Diário de caçada, Prêmios do Sabá, Cartas malditas, Mapa das noites e Cápsula do tempo. */
export function RetroBlock({ data, year, isOrganizer }: { data: Data; year: number; isOrganizer: boolean }) {
  const n = data.numbers;
  const sabbat = data.sabbat.filter((c) => c.key !== "carta-maldita");
  const cursed = data.sabbat.find((c) => c.key === "carta-maldita");
  return (
    <>
      <section className="rt-section rb-numbers">
        <h2>Números do ano</h2>
        <div className="rb-grid">
          <div><strong>{n.nights}</strong><span>noites de jogo</span></div>
          <div><strong>{n.tables}</strong><span>mesas validadas</span></div>
          <div><strong>{n.hours}h</strong><span>de relógio rodando</span></div>
          <div><strong>{n.ousts}</strong><span>eliminações</span></div>
          <div><strong>{n.players}</strong><span>jogadores na mesa</span></div>
          {n.cardOfYear && <div className="wide"><strong className="text">{n.cardOfYear[0]}</strong><span>carta do ano, {n.cardOfYear[1]} cópias nos decks jogados</span></div>}
          {n.clanOfYear && <div className="wide"><strong className="text">{n.clanOfYear[0]}</strong><span>clã do ano, o favorito de quem jogou</span></div>}
        </div>
      </section>

      <section className="rt-section">
        <h2>Momentos da temporada</h2>
        {data.moments.length === 0 && <p className="faint">Nenhum momento marcado ainda.</p>}
        <div className="rb-moments">
          {data.moments.map((m) => (
            <article key={m.id} className="panel rb-moment">
              {m.uploadId && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/imagens/${m.uploadId}`} alt="" loading="lazy" />
              )}
              <small>{shortDate(m.date)}</small>
              <h3>{m.title}</h3>
              {m.text && <p>{m.text}</p>}
              {isOrganizer && (
                <form action={deleteMoment}>
                  <input type="hidden" name="id" value={m.id} />
                  <button type="submit" className="linklike danger">Apagar</button>
                </form>
              )}
            </article>
          ))}
        </div>
        {isOrganizer && (
          <details className="card cm-new">
            <summary>Marcar um momento</summary>
            <ActionForm action={saveMoment} submitLabel="Marcar momento">
              <div className="cp-grid two">
                <label>Data<input type="date" name="date" required min={`${year}-01-01`} max={`${year}-12-31`} /></label>
                <label>Título<input name="title" required maxLength={100} placeholder="Ex.: A virada do Diego com 1 de pool" /></label>
              </div>
              <label>O que aconteceu<textarea name="text" maxLength={600} /></label>
              <ImageField />
            </ActionForm>
          </details>
        )}
      </section>

      {data.photos.length > 0 && (
        <section className="rt-section">
          <h2>Galeria da noite</h2>
          <div className="gl-grid">
            {data.photos.map((p) => (
              <figure key={p.id}>
                <a href={`/api/imagens/${p.uploadId}`} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/imagens/${p.uploadId}`} alt={p.caption || "Foto da noite"} loading="lazy" />
                </a>
                <figcaption>{shortDate(p.date)}{p.caption ? ` · ${p.caption}` : ""}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {data.notes.length > 0 && (
        <section className="rt-section">
          <h2>Diário de caçada</h2>
          <ul className="rb-quotes">
            {data.notes.map((q) => (
              <li key={`${q.gameDayId}-${q.round}-${q.tableNumber}-${q.playerId}`}>
                <blockquote>“{q.text}”</blockquote>
                <small>{q.name} · mesa {q.tableNumber} de {shortDate(q.date)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rt-section">
        <h2>Prêmios do Sabá</h2>
        <div className="rt-cards">
          {sabbat.map((c) => (
            <div key={c.key} className="panel rt-award">
              <span className="label">{c.label}</span>
              {c.winner && c.votes ? <strong className="deck">{c.winner}</strong> : <strong className="deck faint">Sem votos</strong>}
              <small>{c.votes ? `${c.votes} ${c.votes === 1 ? "voto" : "votos"} de ${c.total}` : c.hint}</small>
              {c.notes[0] && <small>“{c.notes[0]}”</small>}
            </div>
          ))}
        </div>
        {cursed && (
          <div className="panel rt-award rb-cursed">
            <span className="label">Carta maldita do ano</span>
            <strong className="deck">{cursed.votes ? cursed.winner : "Sem votos"}</strong>
            <small>{cursed.votes ? `${cursed.votes} ${cursed.votes === 1 ? "voto" : "votos"} de ${cursed.total}: a carta mais irritante de enfrentar` : cursed.hint}</small>
          </div>
        )}
        <p className="faint"><Link href="/retrospectiva/votacao">Ir para a votação</Link></p>
      </section>

      {data.places.length > 0 && (
        <section className="rt-section">
          <h2>Mapa das noites</h2>
          <ul className="rb-places">
            {data.places.map(([place, p]) => (
              <li key={place}>
                <strong>{place}</strong>
                <span>{p.nights} {p.nights === 1 ? "noite" : "noites"}</span>
                <small>{p.first === p.last ? shortDate(p.first) : `de ${MONTHS[Number(p.first.slice(5, 7)) - 1]} a ${MONTHS[Number(p.last.slice(5, 7)) - 1]}`}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rt-section">
        <h2>Cápsula do tempo</h2>
        {data.predictions.length === 0 ? (
          <p className="faint">Ninguém escreveu previsão para {year}.</p>
        ) : (
          <ul className="rb-quotes">
            {data.predictions.map((p) => (
              <li key={p.playerId}>
                <blockquote>“{p.text}”</blockquote>
                <small>{p.name}, previsão para {year}</small>
              </li>
            ))}
          </ul>
        )}
        <p className="faint"><Link href="/retrospectiva/capsula">Escrever a minha previsão</Link></p>
      </section>
    </>
  );
}
