import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { createAchievement, grantAward, revokeAward, toggleAchievement, updateAchievement } from "@/app/actions/awards";
import { getDb, schema } from "@/db";
import { awardCatalog } from "@/lib/awardCatalog";
import { requireOrganizer } from "@/lib/auth";
import { shortDate, todayIso } from "@/lib/dates";
import { allAwardRows } from "@/lib/queries";

const ERRORS: Record<string, string> = {
  repetida: "Esse jogador já tem essa conquista.",
  data: "Escolha a data.",
  campos: "Escolha o jogador e a conquista.",
  nome: "Dê um nome para a conquista.",
};

const AUTOMATIC = [
  ["Primeiro sangue", "Fez o primeiro GW"],
  ["Banquete", "Fez 3 GW ou mais num mesmo dia de jogo"],
  ["Ancião", "Jogou 50 mesas"],
  ["Arsenal", "Jogou com 3 decks diferentes"],
];

export default async function ConquistasOrganizador({ searchParams }: { searchParams: Promise<{ erro?: string; ok?: string }> }) {
  await requireOrganizer();
  const { erro, ok } = await searchParams;
  const db = await getDb();
  const [players, catalog, given] = await Promise.all([
    db.select().from(schema.players).where(eq(schema.players.active, true)).orderBy(asc(schema.players.name)),
    awardCatalog(),
    allAwardRows(),
  ]);
  const conquests = [...catalog.values()].filter((a) => a.kind === "conquista");
  const custom = conquests.filter((a) => a.custom);
  const builtIn = conquests.filter((a) => !a.custom);
  const history = given.filter((g) => catalog.get(g.award)?.kind === "conquista").reverse();
  const timesGiven = (key: string) => given.filter((g) => g.award === key).length;

  return (
    <div className="org-awards">
      <div className="lb-head">
        <div>
          <h1>Conquistas</h1>
          <p className="lb-sub">Crie conquistas para momentos memoráveis e entregue a quem conquistou. Elas aparecem no perfil do jogador.</p>
        </div>
      </div>

      <section className="panel" id="entregar">
        <h2>Entregar conquista</h2>
        {erro && ERRORS[erro] && erro !== "nome" && <p className="error">{ERRORS[erro]}</p>}
        <form action={grantAward} className="oa-form">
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
            Conquista
            <select name="award" required defaultValue="">
              <option value="" disabled>Escolha</option>
              {custom.some((a) => a.active) && (
                <optgroup label="Criadas por você">
                  {custom.filter((a) => a.active).map((a) => (
                    <option key={a.key} value={a.key}>{a.name}</option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Jogadas de V:TES">
                {builtIn.map((a) => (
                  <option key={a.key} value={a.key}>{a.name}</option>
                ))}
              </optgroup>
            </select>
          </label>
          <label>
            Data
            <input type="date" name="date" required defaultValue={todayIso()} />
          </label>
          <label className="wide">
            Descrição (o que aconteceu)
            <textarea name="note" rows={2} maxLength={300} placeholder="ex.: Venceu a final com Withdraw, a mesa inteira aplaudiu" />
          </label>
          <button type="submit">Entregar</button>
        </form>
      </section>

      <section className="panel" id="criar">
        <h2>Suas conquistas</h2>
        {erro === "nome" && <p className="error">{ERRORS.nome}</p>}
        {ok === "criada" && <p className="ok">Conquista criada. Ela já aparece na lista de entrega.</p>}
        <form action={createAchievement} className="oa-form">
          <label>
            Nome
            <input name="name" required maxLength={60} placeholder="ex.: Noite das 6 horas" />
          </label>
          <label className="wide">
            Descrição
            <input name="description" maxLength={200} placeholder="ex.: Jogou a mesa mais longa da história do playgroup" />
          </label>
          <button type="submit">Criar conquista</button>
        </form>

        {custom.length > 0 && (
          <ul className="oa-list">
            {custom.map((a) => (
              <li key={a.key} className={a.active ? "" : "off"}>
                <i className="seal" />
                <div className="oa-info">
                  <strong>{a.name}{!a.active && <em> · arquivada</em>}</strong>
                  <small>{a.how || "Sem descrição"} · entregue {timesGiven(a.key)}×</small>
                </div>
                <details className="oa-edit">
                  <summary>Editar</summary>
                  <form action={updateAchievement}>
                    <input type="hidden" name="id" value={a.key.slice(1)} />
                    <input name="name" defaultValue={a.name} required maxLength={60} />
                    <input name="description" defaultValue={a.how} maxLength={200} />
                    <button type="submit">Salvar</button>
                  </form>
                </details>
                <form action={toggleAchievement}>
                  <input type="hidden" name="id" value={a.key.slice(1)} />
                  <button className="secondary" type="submit">{a.active ? "Arquivar" : "Reativar"}</button>
                </form>
              </li>
            ))}
          </ul>
        )}

        <details className="oa-builtin">
          <summary>Conquistas que já vêm no site</summary>
          <ul className="oa-list">
            {builtIn.map((a) => (
              <li key={a.key}>
                <i className="seal" />
                <div className="oa-info">
                  <strong>{a.name}</strong>
                  <small>{a.how} · entregue {timesGiven(a.key)}×</small>
                </div>
              </li>
            ))}
            {AUTOMATIC.map(([name, how]) => (
              <li key={name}>
                <i className="seal" />
                <div className="oa-info">
                  <strong>{name}</strong>
                  <small>{how} · automática</small>
                </div>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section className="panel" id="historico">
        <h2>Entregues</h2>
        {history.length === 0 ? (
          <p className="pf-none">Nenhuma conquista entregue ainda.</p>
        ) : (
          <ul className="oa-list">
            {history.map((g) => (
              <li key={g.id}>
                <span className="oa-date">{g.date ? `${shortDate(g.date)} ${g.date.slice(0, 4)}` : "—"}</span>
                <div className="oa-info">
                  <strong>
                    {catalog.get(g.award)?.name} · <Link href={`/jogadores/${g.playerId}`}>{g.playerName}</Link>
                  </strong>
                  {g.note && <small>{g.note}</small>}
                </div>
                <form action={revokeAward}>
                  <input type="hidden" name="id" value={g.id} />
                  <button className="secondary" type="submit">Desfazer</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
