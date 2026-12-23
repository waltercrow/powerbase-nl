import Link from "next/link";
import { and, eq, inArray, ne } from "drizzle-orm";
import { importCollection, setCollectionCount } from "@/app/actions/collection";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { cardKey, missingCards } from "@/lib/collection";
import { playerDecks } from "@/lib/queries";

export const metadata = { title: "Minha coleção · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Coleção do jogador e o que falta para montar cada deck, com quem do grupo tem a carta. */
export default async function ColecaoPage({ searchParams }: { searchParams: Promise<{ deck?: string; q?: string }> }) {
  const me = await requirePlayer();
  const sp = await searchParams;
  const db = await getDb();
  const mine = await db.select().from(schema.collection).where(eq(schema.collection.playerId, me.id)).orderBy(schema.collection.cardName);
  const have = new Map(mine.map((r) => [r.cardName, r.count]));
  const total = mine.reduce((n, r) => n + r.count, 0);
  const decks = await playerDecks(me.id);
  const deck = decks.find((d) => String(d.deck.id) === sp.deck) ?? null;
  const missing = deck ? missingCards(deck.versions[0]?.cards ?? [], have) : [];
  // Quem do grupo tem a carta: na coleção ou oferecendo no Market Square.
  const names = missing.map((m) => m.name);
  const [others, offers] = names.length
    ? await Promise.all([
        db
          .select({ cardName: schema.collection.cardName, count: schema.collection.count, playerId: schema.players.id, name: schema.players.name })
          .from(schema.collection)
          .innerJoin(schema.players, eq(schema.players.id, schema.collection.playerId))
          .where(and(ne(schema.collection.playerId, me.id), inArray(schema.collection.cardName, names), eq(schema.players.active, true))),
        db
          .select({ cardName: schema.trades.cardName, count: schema.trades.count, playerId: schema.players.id, name: schema.players.name })
          .from(schema.trades)
          .innerJoin(schema.players, eq(schema.players.id, schema.trades.playerId))
          .where(and(eq(schema.trades.kind, "tenho"), ne(schema.trades.playerId, me.id), inArray(schema.trades.cardName, names), eq(schema.players.active, true))),
      ])
    : [[], []];
  const whoHas = (name: string) => {
    const k = cardKey(name);
    const by = new Map<number, { name: string; count: number; trade: boolean }>();
    for (const o of others) if (cardKey(o.cardName) === k) by.set(o.playerId, { name: o.name, count: o.count, trade: false });
    for (const o of offers) if (cardKey(o.cardName) === k) by.set(o.playerId, { name: o.name, count: o.count, trade: true });
    return [...by.entries()];
  };
  const q = (sp.q ?? "").trim().toLowerCase();
  const shown = q ? mine.filter((r) => r.cardName.toLowerCase().includes(q)) : mine;

  return (
    <>
      <h1>Minha coleção</h1>
      <p className="muted">
        {mine.length ? `${mine.length} cartas diferentes, ${total} cópias.` : "Marque as cartas que você tem."} A coleção mostra o que falta para montar cada deck e quem do grupo tem a carta.
      </p>

      <section className="card">
        <h2>Falta para montar</h2>
        <form className="row" action="/colecao">
          <label>
            Deck
            <select name="deck" defaultValue={deck ? String(deck.deck.id) : ""}>
              <option value="">Escolha um deck</option>
              {decks.map((d) => <option key={d.deck.id} value={d.deck.id}>{d.deck.name}</option>)}
            </select>
          </label>
          <button type="submit" className="secondary">Ver o que falta</button>
        </form>
        {deck && (missing.length === 0 ? (
          <p>Você tem todas as cartas de <b>{deck.deck.name}</b>.</p>
        ) : (
          <>
            <p>Faltam {missing.reduce((n, m) => n + m.need, 0)} cópias de {missing.length} cartas para montar <b>{deck.deck.name}</b>.</p>
            <ul className="cl-miss">
              {missing.map((m) => {
                const who = whoHas(m.name);
                return (
                  <li key={m.name}>
                    <span><b>{m.need}×</b> <Link href={`/grimorio?carta=${encodeURIComponent(m.name)}`}>{m.name}</Link></span>
                    <small className="faint">
                      {who.length ? <>Tem: {who.map(([id, w], i) => <span key={id}>{i > 0 && ", "}<Link href={`/jogadores/${id}`}>{w.name.split(" ")[0]}</Link> ({w.count}{w.trade ? ", troca" : ""})</span>)}</> : "Ninguém do grupo marcou esta carta."}
                    </small>
                  </li>
                );
              })}
            </ul>
            <p className="faint">Peça no <Link href="/market-square">Market Square</Link> as que ninguém tem para trocar.</p>
          </>
        ))}
      </section>

      <section className="card">
        <h2>Importar cartas</h2>
        <ActionForm action={importCollection} submitLabel="Importar">
          <label>
            Uma carta por linha, com a quantidade
            <textarea name="list" rows={8} required placeholder={"4x Govern the Unaligned\n2 Dominate Kine\n1x Arika"} />
          </label>
          <label><input type="radio" name="mode" value="add" defaultChecked /> Somar às cartas que já estão</label>
          <label><input type="radio" name="mode" value="replace" /> Substituir a coleção inteira</label>
        </ActionForm>
      </section>

      {mine.length > 0 && (
        <section className="card">
          <h2>Cartas</h2>
          <form action="/colecao" className="row">
            {deck && <input type="hidden" name="deck" value={deck.deck.id} />}
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Filtrar pelo nome" aria-label="Filtrar pelo nome" />
            <button type="submit" className="secondary">Filtrar</button>
          </form>
          <ul className="cl-list">
            {shown.slice(0, 500).map((r) => (
              <li key={r.cardName}>
                <form action={setCollectionCount}>
                  <input type="hidden" name="cardName" value={r.cardName} />
                  <input name="count" type="number" min={0} max={999} defaultValue={r.count} aria-label={`Cópias de ${r.cardName}`} />
                  <button type="submit" className="linklike">Salvar</button>
                </form>
                <Link href={`/grimorio?carta=${encodeURIComponent(r.cardName)}`}>{r.cardName}</Link>
              </li>
            ))}
          </ul>
          {shown.length > 500 && <p className="faint">Mostrando 500 de {shown.length}. Use o filtro.</p>}
        </section>
      )}
    </>
  );
}
