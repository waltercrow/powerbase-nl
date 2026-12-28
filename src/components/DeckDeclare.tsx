import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { declareDeck } from "@/app/actions/decks";
import { ActionForm } from "@/components/ActionForm";

/** Decks de um jogador para escolher na mesa: a versão mais nova de cada um. */
export async function latestDecks(playerId: number) {
  const db = await getDb();
  const rows = await db
    .select({ deckId: schema.decks.id, name: schema.decks.name, versionId: schema.deckVersions.id, version: schema.deckVersions.version })
    .from(schema.decks)
    .innerJoin(schema.deckVersions, eq(schema.deckVersions.deckId, schema.decks.id))
    .where(eq(schema.decks.playerId, playerId))
    .orderBy(desc(schema.decks.isMain), schema.decks.name, desc(schema.deckVersions.version));
  return rows.filter((r, i) => rows.findIndex((o) => o.deckId === r.deckId) === i);
}

type Seat = { playerId: number; name: string; seat: number };

/**
 * Deck da mesa: antes do relógio começar, cada jogador escolhe o deck que vai jogar.
 * Fica guardada a versão exata daquele momento: é ela que vale para o dia.
 */
export async function DeckDeclare({ ids, seats, me, isOrganizer, started, ended = false, closed = false }: { ids: { gameDayId: number; round: number; tableNumber: number }; seats: Seat[]; me: number; isOrganizer: boolean; started: boolean; ended?: boolean; closed?: boolean }) {
  if (!seats.length) return null;
  const db = await getDb();
  const ids2 = seats.map((s) => s.playerId);
  const [declared, decks] = await Promise.all([
    db
      .select({ playerId: schema.tableSeats.playerId, versionId: schema.tableSeats.deckVersionId, name: schema.decks.name, version: schema.deckVersions.version })
      .from(schema.tableSeats)
      .innerJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.tableSeats.deckVersionId))
      .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(and(eq(schema.tableSeats.gameDayId, ids.gameDayId), eq(schema.tableSeats.round, ids.round), eq(schema.tableSeats.tableNumber, ids.tableNumber))),
    db
      .select({ deckId: schema.decks.id, playerId: schema.decks.playerId, name: schema.decks.name, versionId: schema.deckVersions.id, version: schema.deckVersions.version })
      .from(schema.decks)
      .innerJoin(schema.deckVersions, eq(schema.deckVersions.deckId, schema.decks.id))
      .where(inArray(schema.decks.playerId, ids2))
      .orderBy(schema.decks.name, desc(schema.deckVersions.version)),
  ]);
  // A versão mais nova de cada deck é a que se declara.
  const latest = new Map<number, (typeof decks)[number]>();
  for (const d of decks) if (!latest.has(d.deckId)) latest.set(d.deckId, d);
  const optionsOf = (pid: number) => [...latest.values()].filter((d) => d.playerId === pid);
  const mine = (pid: number) => declared.find((d) => d.playerId === pid && d.versionId);
  const missing = seats.filter((s) => !mine(s.playerId));
  return (
    <section className="card dd">
      <h3>Deck de cada jogador</h3>
      <p className="faint">
        {started
          ? "Cada mesa conta para o deck jogado nela. Quem ainda não escolheu pode escolher na tela desta mesa."
          : "Cada um escolhe o seu no alto desta tela, no próprio aparelho. Fica guardada a versão exata de agora."}
      </p>
      <ul className="dd-list">
        {seats.map((s) => {
          const d = mine(s.playerId);
          // O próprio deck se escolhe na caixa do topo; aqui o organizador escolhe pelos outros.
          const can = isOrganizer && s.playerId !== me;
          const opts = can ? optionsOf(s.playerId) : [];
          return (
            <li key={s.playerId}>
              <strong>{s.seat}º · {s.name.split(" ")[0]}</strong>
              {d ? (
                closed && s.playerId !== me && !isOrganizer ? (
                  <span className="dd-ok" title="Torneio: a lista fica fechada até o fim">✓ declarou</span>
                ) : (
                  <span className="dd-ok">✓ {d.name} <small className="faint">v{d.version}</small></span>
                )
              ) : (
                <span className="faint">não declarou</span>
              )}
              {can && (opts.length ? (
                <ActionForm action={declareDeck} submitLabel={d ? "Trocar" : "Declarar"} className="dd-form">
                  <input type="hidden" name="gameDayId" value={ids.gameDayId} />
                  <input type="hidden" name="round" value={ids.round} />
                  <input type="hidden" name="tableNumber" value={ids.tableNumber} />
                  <input type="hidden" name="playerId" value={s.playerId} />
                  <select name="deckVersionId" defaultValue={d?.versionId ?? opts[0].versionId}>
                    {opts.map((o) => <option key={o.versionId} value={o.versionId}>{o.name} (v{o.version})</option>)}
                  </select>
                </ActionForm>
              ) : (
                <small className="faint">sem deck no site</small>
              ))}
            </li>
          );
        })}
      </ul>
      {(!started || ended) && missing.length > 0 && <p className="faint">Falta declarar: {missing.map((s) => s.name.split(" ")[0]).join(", ")}.</p>}
    </section>
  );
}
