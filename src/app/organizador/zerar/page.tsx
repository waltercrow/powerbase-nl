import Link from "next/link";
import { asc, count } from "drizzle-orm";
import { resetTestData } from "@/app/actions/reset";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { FIRST_SEASON } from "@/lib/season";

export const metadata = { title: "Apagar dados de teste · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Apaga os dados de teste antes de divulgar o site, mantendo as contas. */
export default async function ZerarPage({ searchParams }: { searchParams: Promise<{ erro?: string; ok?: string }> }) {
  const me = await requireOrganizer();
  const sp = await searchParams;
  const db = await getDb();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const n = async (t: any): Promise<number> => (await db.select({ n: count() }).from(t))[0]?.n ?? 0;
  const [days, results, decks, awards, notes, trades, requests, marks, learn, log] = await Promise.all([
    n(schema.gameDays), n(schema.results), n(schema.decks), n(schema.playerAwards), n(schema.notifications),
    n(schema.trades), n(schema.cardRequests), n(schema.availability), n(schema.learnProgress), n(schema.auditLog),
  ]);
  const players = await db
    .select({ id: schema.players.id, name: schema.players.name, veknId: schema.players.veknId, isOrganizer: schema.players.isOrganizer })
    .from(schema.players)
    .orderBy(asc(schema.players.name));
  const items = [
    [days, "dias de jogo e torneios (com mesas, relógios e resultados)"],
    [results, "linhas de resultado (GW, VP e TP)"],
    [decks, "decks"],
    [awards, "conquistas e destaques dados"],
    [notes, "avisos"],
    [trades + requests, "trocas e pedidos de carta"],
    [marks, "marcações de presença no calendário"],
    [learn, "lições marcadas no Aprender"],
    [log, "linhas do registro de ações"],
  ] as const;
  const empty = items.every(([v]) => v === 0);

  return (
    <>
      <p className="muted"><Link href="/organizador/jogadores">Organizador</Link> › apagar dados de teste</p>
      <h1>Apagar dados de teste</h1>
      {sp.ok && <p className="msg ok">Pronto: os dados de teste foram apagados. O site está limpo para a temporada {FIRST_SEASON}.</p>}
      <div className="card">
        <p>
          Antes de divulgar o site, apague o que foi lançado nos testes. As contas ficam, com nome, VEKN ID, foto e código de acesso.
          O ranking e a retrospectiva só contam a partir da temporada {FIRST_SEASON}.
        </p>
        {empty ? (
          <p className="muted">Não há dados de jogo para apagar.</p>
        ) : (
          <ul className="zr-list">
            {items.filter(([v]) => v > 0).map(([v, label]) => <li key={label}><b>{v}</b> {v === 1 ? label.replace(/^(\S+?)s\b/, "$1").replace("linhas", "linha").replace("lições marcadas", "lição marcada") : label}</li>)}
          </ul>
        )}
      </div>

      <form action={resetTestData} className="card zr-form">
        <h2>Contas</h2>
        <p className="muted">Marque só as contas de teste que devem sumir. As outras ficam, sem nenhum resultado.</p>
        <ul className="zr-players">
          {players.map((p) => (
            <li key={p.id}>
              <label>
                <input type="checkbox" name="remove" value={p.id} disabled={p.id === me.id} />
                <span>{p.name}</span>
                <small>{[p.id === me.id ? "você (fica)" : p.isOrganizer ? "organizador" : "", p.veknId ? `VEKN ${p.veknId}` : "sem VEKN ID"].filter(Boolean).join(" · ")}</small>
              </label>
            </li>
          ))}
        </ul>
        <h2>Confirmar</h2>
        <p>Não dá para desfazer. Para confirmar, escreva ZERAR.</p>
        <label>Confirmação <input name="confirm" autoComplete="off" required /></label>
        {sp.erro === "confirmar" && <p className="msg error">Escreva ZERAR para confirmar.</p>}
        <button type="submit" className="danger">Apagar os dados de teste</button>
      </form>
    </>
  );
}
