import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { castVote } from "@/app/actions/retro";
import { ActionForm } from "@/components/ActionForm";
import { requirePlayer } from "@/lib/auth";
import { todayIso } from "@/lib/dates";
import { SABBAT_AWARDS } from "@/lib/retroBlock";
import { retroContribOpen } from "@/lib/settings";

export const metadata = { title: "Prêmios do Sabá · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Prêmios do Sabá e Cartas malditas: a votação de fim de ano. O resultado sai na retrospectiva. */
export default async function VotacaoPage() {
  const me = await requirePlayer();
  if (!(await retroContribOpen(me))) notFound();
  const year = Number(todayIso().slice(0, 4));
  const db = await getDb();
  const [players, decks, mine] = await Promise.all([
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players).where(eq(schema.players.active, true)).orderBy(schema.players.name),
    db
      .select({ id: schema.decks.id, name: schema.decks.name, owner: schema.players.name })
      .from(schema.decks)
      .innerJoin(schema.players, eq(schema.players.id, schema.decks.playerId))
      .where(eq(schema.players.active, true))
      .orderBy(schema.players.name, schema.decks.name),
    db.select().from(schema.retroVotes).where(and(eq(schema.retroVotes.year, year), eq(schema.retroVotes.voterId, me.id))),
  ]);
  return (
    <div className="cm">
      <p className="muted"><Link href={`/retrospectiva?ano=${year}`}>Retrospectiva</Link> › Prêmios do Sabá</p>
      <h1>Prêmios do Sabá {year}</h1>
      <p className="muted">Um voto por categoria. Dá para trocar o voto até a retrospectiva abrir. Ninguém vê em quem você votou: só o resultado aparece.</p>
      {SABBAT_AWARDS.map((c) => {
        const v = mine.find((x) => x.category === c.key);
        return (
          <section key={c.key} className="card rv-cat">
            <h2>{c.label}</h2>
            <p className="faint">{c.hint}</p>
            <ActionForm action={castVote} submitLabel={v ? "Trocar meu voto" : "Votar"}>
              <input type="hidden" name="year" value={year} />
              <input type="hidden" name="category" value={c.key} />
              {c.pick === "player" && (
                <select name="choice" defaultValue={v?.choice ?? ""} required>
                  <option value="" disabled>Escolha um jogador</option>
                  {players.filter((p) => p.id !== me.id).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              )}
              {c.pick === "deck" && (
                <select name="choice" defaultValue={v?.choice ?? ""} required>
                  <option value="" disabled>Escolha um deck</option>
                  {decks.map((d) => (
                    <option key={d.id} value={d.id}>{d.owner.split(" ")[0]} · {d.name}</option>
                  ))}
                </select>
              )}
              {c.pick === "card" && <input name="choice" defaultValue={v?.choice ?? ""} required maxLength={80} placeholder="Nome da carta, em inglês" />}
              {c.key === "jogada" && <input name="note" defaultValue={v?.note ?? ""} maxLength={200} placeholder="Qual foi a jogada?" />}
            </ActionForm>
          </section>
        );
      })}
    </div>
  );
}
