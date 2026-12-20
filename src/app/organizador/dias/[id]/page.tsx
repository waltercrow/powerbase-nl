import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { grantAward, revokeAward } from "@/app/actions/awards";
import { deleteGameDay, saveResults, updateGameDay } from "@/app/actions/gamedays";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { awardCatalog } from "@/lib/awardCatalog";
import type { AwardDef } from "@/lib/awards";

export default async function DiaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  await requireOrganizer();
  const { id } = await params;
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, Number(id)));
  if (!day) notFound();

  const [players, results, awards] = await Promise.all([
    db.select().from(schema.players).where(eq(schema.players.active, true)).orderBy(asc(schema.players.name)),
    db
      .select({ result: schema.results, deckName: schema.decks.name })
      .from(schema.results)
      .leftJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
      .leftJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(eq(schema.results.gameDayId, day.id)),
    db
      .select({ award: schema.playerAwards, playerName: schema.players.name })
      .from(schema.playerAwards)
      .innerJoin(schema.players, eq(schema.players.id, schema.playerAwards.playerId))
      .where(eq(schema.playerAwards.gameDayId, day.id))
      .orderBy(asc(schema.playerAwards.createdAt)),
  ]);
  const awardByKey = await awardCatalog();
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

      {(["conquista", "destaque"] as const).map((kind) => {
        const list = awards.filter((a) => awardByKey.get(a.award.award)?.kind === kind);
        const options: AwardDef[] = [...awardByKey.values()].filter((a) => a.kind === kind && a.active);
        return (
          <section key={kind} className="card awards-admin" id={kind === "conquista" ? "conquistas" : "destaques"}>
            <h2>{kind === "conquista" ? "Conquistas" : "Destaques do dia"}</h2>
            <p className="muted">
              {kind === "conquista"
                ? "Marcos raros ou primeiras vezes. Cada jogador ganha cada conquista uma vez só."
                : "Jogadas marcantes da noite, para relembrar na retrospectiva do fim do ano."}
            </p>
            {kind === "conquista" && erro === "repetida" && <p className="error">Esse jogador já tem essa conquista.</p>}
            {kind === "destaque" && erro === "detalhe" && <p className="error">Descreva o lance no detalhe.</p>}
            {list.length > 0 && (
              <ul className="awards-given">
                {list.map(({ award, playerName }) => (
                  <li key={award.id}>
                    <i className={kind === "conquista" ? "seal" : "spark"} />
                    <span>
                      <strong>{awardByKey.get(award.award)?.name ?? award.award}</strong> · {playerName}
                      {award.note && <small> · {award.note}</small>}
                    </span>
                    <form action={revokeAward}>
                      <input type="hidden" name="id" value={award.id} />
                      <input type="hidden" name="gameDayId" value={day.id} />
                      <button className="secondary" type="submit">Desfazer</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <form action={grantAward} className="row">
              <input type="hidden" name="gameDayId" value={day.id} />
              <label>
                Jogador
                <select name="playerId" required defaultValue="">
                  <option value="" disabled>Escolha</option>
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label>
                {kind === "conquista" ? "Conquista" : "Jogada"}
                <select name="award" required defaultValue="">
                  <option value="" disabled>Escolha</option>
                  {options.map((a) => (
                    <option key={a.key} value={a.key}>{a.name}: {a.how}</option>
                  ))}
                </select>
              </label>
              <label>
                Detalhe {kind === "conquista" ? "(opcional)" : ""}
                <input name="note" maxLength={200} placeholder={kind === "conquista" ? "ex.: mesa 2, com Tremere" : "ex.: Govern em cadeia e duas eliminações"} />
              </label>
              <button type="submit">{kind === "conquista" ? "Dar conquista" : "Registrar destaque"}</button>
            </form>
          </section>
        );
      })}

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
