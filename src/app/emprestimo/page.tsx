import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { requestLoan } from "@/app/actions/decks";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";

export const metadata = { title: "Decks de empréstimo · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Decks que os jogadores emprestam para quem está começando jogar na noite. */
export default async function EmprestimoPage() {
  const me = await requirePlayer();
  const db = await getDb();
  const decks = await db
    .select({ id: schema.decks.id, name: schema.decks.name, archetype: schema.decks.archetype, isPrivate: schema.decks.isPrivate, ownerId: schema.players.id, owner: schema.players.name })
    .from(schema.decks)
    .innerJoin(schema.players, eq(schema.players.id, schema.decks.playerId))
    .where(and(eq(schema.decks.lendable, true), eq(schema.players.active, true)))
    .orderBy(schema.decks.name);
  return (
    <>
      <h1>Decks de empréstimo</h1>
      <p className="muted">Ainda não tem deck? Escolha um destes, peça emprestado e o dono leva no próximo encontro. Quer emprestar um seu? Em Meus decks, toque em &quot;Emprestar para novatos&quot;.</p>
      {decks.length === 0 ? (
        <p className="card">Nenhum deck disponível agora.</p>
      ) : (
        <ul className="ln-list">
          {decks.map((d) => (
            <li key={d.id} className="card">
              <div>
                <b>{d.isPrivate ? d.name : <Link href={`/jogadores/${d.ownerId}?deck=${d.id}`}>{d.name}</Link>}</b>
                {d.archetype && <small className="faint"> · {d.archetype}</small>}
                <br />
                <span className="faint">de {d.owner}</span>
              </div>
              {d.ownerId === me.id ? (
                <small className="faint">Este deck é seu.</small>
              ) : (
                <ActionForm action={requestLoan} submitLabel="Quero pegar emprestado">
                  <input type="hidden" name="deckId" value={d.id} />
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
