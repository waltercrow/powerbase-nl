import Link from "next/link";
import { decideDeckChange } from "@/app/actions/decks";
import { requireOrganizer } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { deckChangeRequestRows } from "@/lib/queries";

const when = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "short" });

export default async function PedidosPage() {
  await requireOrganizer();
  const all = await deckChangeRequestRows();
  const pending = all.filter((r) => r.req.status === "pendente");
  const decided = all.filter((r) => r.req.status !== "pendente").slice(0, 20);

  return (
    <div className="org-awards">
      <div className="lb-head">
        <div>
          <h1>Trocas de deck</h1>
          <p className="lb-sub">Depois de confirmado, o deck de um dia fica travado. Quando um jogador pede para trocar, o pedido aparece aqui.</p>
        </div>
      </div>

      <section className="panel">
        <h2>Aguardando você {pending.length > 0 && <span className="count-pill">{pending.length}</span>}</h2>
        {pending.length === 0 ? (
          <p className="pf-none">Nenhum pedido pendente.</p>
        ) : (
          <ul className="oa-list">
            {pending.map((r) => (
              <li key={r.req.id}>
                <span className="oa-date">{shortDate(r.date)} {r.date.slice(0, 4)}</span>
                <div className="oa-info">
                  <strong>
                    <Link href={`/jogadores/${r.req.playerId}`}>{r.playerName}</Link>: {r.fromName} → {r.toName}
                  </strong>
                  <small>
                    Pedido em {when(r.req.createdAt)}
                    {r.req.reason && ` · “${r.req.reason}”`}
                  </small>
                </div>
                <form action={decideDeckChange} className="oa-decide">
                  <input type="hidden" name="id" value={r.req.id} />
                  <button type="submit" name="decisao" value="recusar" className="secondary">Recusar</button>
                  <button type="submit" name="decisao" value="aprovar">Aprovar</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      {decided.length > 0 && (
        <section className="panel">
          <h2>Decididos</h2>
          <ul className="oa-list">
            {decided.map((r) => (
              <li key={r.req.id}>
                <span className="oa-date">{shortDate(r.date)} {r.date.slice(0, 4)}</span>
                <div className="oa-info">
                  <strong>
                    {r.playerName}: {r.fromName} → {r.toName}
                  </strong>
                  <small>{r.req.reason && `“${r.req.reason}” · `}{r.req.decidedAt && `decidido em ${when(r.req.decidedAt)}`}</small>
                </div>
                <span className={`status-pill ${r.req.status}`}>{r.req.status === "aprovado" ? "Aprovado" : "Recusado"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
