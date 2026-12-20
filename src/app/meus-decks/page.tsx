import Link from "next/link";
import { importNewDeck, refreshDeck, renameDeck, toggleDeckPrivacy } from "@/app/actions/decks";
import { ActionForm } from "@/components/ActionForm";
import { DeckSheet } from "@/components/DeckSheet";
import { requirePlayer } from "@/lib/auth";
import { cryptInfo } from "@/lib/cardInfo";
import { playerDecks, playerHistory } from "@/lib/queries";
import { DeleteDeck } from "./DeleteDeck";

const SOURCE: Record<string, string> = { vdb: "VDB", amaranth: "Amaranth", vtesdecks: "VTES Decks", texto: "lista em texto" };
const dateBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export default async function MeusDecksPage({ searchParams }: { searchParams: Promise<{ deck?: string; erro?: string; ok?: string }> }) {
  const player = await requirePlayer();
  const sp = await searchParams;
  const [decks, history] = await Promise.all([playerDecks(player.id), playerHistory(player.id)]);

  const usage = (versionIds: number[]) => {
    const rows = history.filter((h) => h.deckVersionId && versionIds.includes(h.deckVersionId));
    return { days: rows.length, tables: rows.reduce((n, r) => n + r.tables, 0), gw: rows.reduce((n, r) => n + r.gw, 0) };
  };
  const selected = decks.find((d) => String(d.deck.id) === sp.deck) ?? decks[0];
  const latest = selected?.versions[0];
  const info = latest ? await cryptInfo(latest.cards.filter((c) => c.kind === "Crypt").map((c) => c.id)) : new Map();
  const selUsage = selected ? usage(selected.versions.map((v) => v.id)) : null;

  return (
    <div className="md">
      <div className="lb-head">
        <div>
          <h1>Meus decks</h1>
          <p className="lb-sub">Importe pelo link do VDB, Amaranth ou VTES Decks. Quando o deck mudar na origem, atualize e uma versão nova é guardada.</p>
        </div>
      </div>

      {sp.ok === "apagado" && <p className="ok">Deck apagado.</p>}

      <section className="panel md-import">
        <h2>Importar deck</h2>
        <ActionForm action={importNewDeck} submitLabel="Importar" className="md-import-form">
          <label className="grow">
            Link ou lista em texto (TWD, Lackey, JOL)
            <textarea name="input" required rows={2} placeholder="https://vdb.im/decks/..." />
          </label>
          <label>
            Nome do deck (opcional)
            <input name="name" placeholder="usa o nome da origem" />
          </label>
        </ActionForm>
      </section>

      {decks.length === 0 ? (
        <div className="lb-empty">Você ainda não importou nenhum deck.</div>
      ) : (
        <div className="md-grid">
          <nav className="md-list">
            {decks.map(({ deck, versions }) => {
              const u = usage(versions.map((v) => v.id));
              return (
                <Link key={deck.id} href={`/meus-decks?deck=${deck.id}`} className={deck.id === selected?.deck.id ? "on" : ""}>
                  <strong>
                    {deck.name}
                    {deck.isPrivate && <i className="lock" title="Lista privada" />}
                  </strong>
                  <small>
                    v{versions[0].version} · {u.days ? `${u.days} ${u.days === 1 ? "dia" : "dias"} · ${u.gw} GW` : "ainda não jogado"}
                  </small>
                </Link>
              );
            })}
          </nav>

          {selected && latest && selUsage && (
            <section className="panel pf-deck">
              <div className="pf-deck-head">
                <div>
                  <h2>{selected.deck.name}</h2>
                  <p>
                    Versão {latest.version} · importada {selected.deck.source !== "texto" ? `do ${SOURCE[selected.deck.source]} ` : "de lista em texto "}em {dateBr(latest.importedAt)}
                    {selUsage.days > 0 && ` · ${selUsage.days} ${selUsage.days === 1 ? "dia" : "dias"}, ${selUsage.tables} mesas, ${selUsage.gw} GW`}
                  </p>
                </div>
                <div className="pf-deck-tools">
                  <span className="chip">Cripta {latest.cryptCount}</span>
                  <span className="chip">Biblioteca {latest.libraryCount}</span>
                  {selected.deck.sourceUrl && (
                    <a className="btn-ghost" href={selected.deck.sourceUrl} target="_blank" rel="noreferrer">
                      Abrir no {SOURCE[selected.deck.source]} ↗
                    </a>
                  )}
                </div>
              </div>

              <div className="md-actions">
                {selected.deck.sourceUrl && (
                  <ActionForm action={refreshDeck} submitLabel="Atualizar da origem" className="md-refresh">
                    <input type="hidden" name="deckId" value={selected.deck.id} />
                  </ActionForm>
                )}
                <form action={toggleDeckPrivacy}>
                  <input type="hidden" name="deckId" value={selected.deck.id} />
                  <button type="submit" className="secondary">{selected.deck.isPrivate ? "Tornar lista pública" : "Tornar lista privada"}</button>
                </form>
                <details className="md-rename">
                  <summary>Renomear</summary>
                  <form action={renameDeck}>
                    <input type="hidden" name="deckId" value={selected.deck.id} />
                    <input name="name" defaultValue={selected.deck.name} required maxLength={80} />
                    <button type="submit">Salvar</button>
                  </form>
                </details>
                {selUsage.days === 0 ? (
                  <DeleteDeck deckId={selected.deck.id} name={selected.deck.name} />
                ) : (
                  <span className="faint md-note">Deck já jogado não pode ser apagado</span>
                )}
              </div>
              {sp.erro === "usado" && <p className="error">Esse deck já foi usado num dia de jogo e não pode ser apagado.</p>}
              <p className={`md-privacy ${selected.deck.isPrivate ? "priv" : ""}`}>
                {selected.deck.isPrivate
                  ? "Lista privada: no seu perfil aparece só o nome do deck. As cartas ficam visíveis só para você e o organizador."
                  : "Lista pública: qualquer pessoa vê as cartas no seu perfil."}
              </p>

              <DeckSheet cards={latest.cards} info={info} />

              {selected.versions.length > 1 && (
                <div className="md-versions">
                  <p className="lib-title">Versões</p>
                  <ul>
                    {selected.versions.map((v, i) => {
                      const u = usage([v.id]);
                      return (
                        <li key={v.id}>
                          <strong>v{v.version}</strong>
                          {i === 0 && <span className="chip">atual</span>}
                          <span className="dim">
                            {dateBr(v.importedAt)} · cripta {v.cryptCount} · biblioteca {v.libraryCount}
                            {u.days > 0 && ` · ${u.days} ${u.days === 1 ? "dia" : "dias"}`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
