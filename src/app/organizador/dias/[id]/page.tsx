import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { deleteGameDay, saveResults, updateGameDay } from "@/app/actions/gamedays";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";

export default async function DiaPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOrganizer();
  const { id } = await params;
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, Number(id)));
  if (!day) notFound();

  const [players, results] = await Promise.all([
    db.select().from(schema.players).where(eq(schema.players.active, true)).orderBy(asc(schema.players.name)),
    db
      .select({ result: schema.results, deckName: schema.decks.name })
      .from(schema.results)
      .leftJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
      .leftJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(eq(schema.results.gameDayId, day.id)),
  ]);
  const byPlayer = new Map(results.map((r) => [r.result.playerId, r]));

  return (
    <>
      <p className="muted"><Link href="/organizador/dias">Dias de jogo</Link> › {day.date.split("-").reverse().join("/")}</p>
      <h1>Resultados do dia</h1>

      <ActionForm action={saveResults} submitLabel="Salvar resultados">
        <input type="hidden" name="gameDayId" value={day.id} />
        <p className="muted">Preencha só quem jogou. Mesas em branco ou 0 tira o jogador do dia. VP aceita meio ponto (2,5).</p>
        <table>
          <thead>
            <tr><th>Jogador</th><th className="num">Mesas</th><th className="num">VP</th><th className="num">GW</th><th>Deck (o jogador informa)</th></tr>
          </thead>
          <tbody>
            {players.map((p) => {
              const r = byPlayer.get(p.id);
              return (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td className="num"><input className="small" name={`tables_${p.id}`} inputMode="numeric" defaultValue={r?.result.tables ?? ""} /></td>
                  <td className="num"><input className="small" name={`vp_${p.id}`} inputMode="decimal" defaultValue={r ? String(r.result.vp).replace(".", ",") : ""} /></td>
                  <td className="num"><input className="small" name={`gw_${p.id}`} inputMode="numeric" defaultValue={r?.result.gw ?? ""} /></td>
                  <td>{r?.deckName ?? <span className="muted">{r ? "pendente" : ""}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ActionForm>

      <details className="card">
        <summary>Editar data e local</summary>
        <ActionForm action={updateGameDay} submitLabel="Salvar">
          <input type="hidden" name="id" value={day.id} />
          <div className="row">
            <label>Data <input type="date" name="date" defaultValue={day.date} required /></label>
            <label>Local <input name="location" defaultValue={day.location} /></label>
            <label>Observações <input name="notes" defaultValue={day.notes} /></label>
          </div>
        </ActionForm>
        <form action={deleteGameDay}>
          <input type="hidden" name="id" value={day.id} />
          <label><input type="checkbox" name="confirm" /> Confirmo que quero apagar este dia e todos os resultados dele</label>
          <button className="secondary" type="submit">Apagar dia de jogo</button>
        </form>
      </details>
    </>
  );
}
