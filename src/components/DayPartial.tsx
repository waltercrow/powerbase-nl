import Link from "next/link";
import type { loadDayPartial } from "@/lib/dayPartial";

type Data = NonNullable<Awaited<ReturnType<typeof loadDayPartial>>>;

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));
const STATE = { aguardando: "Aguardando", jogando: "Em jogo", encerrada: "Encerrada" } as const;

/** Parcial do dia: mesas e a soma das mesas encerradas. Só entra no placar oficial depois da validação. */
export function DayPartial({ data, meId, links = true }: { data: Data; meId?: number; links?: boolean }) {
  const { day, standings, openTables } = data;
  // Mesa vazia não aparece para os jogadores.
  const tables = data.tables.filter((t) => t.players.length > 0);
  const closed = tables.filter((t) => t.state === "encerrada" && !t.isVoid);
  const validated = closed.length > 0 ? closed.every((t) => t.validated) && openTables === 0 : Boolean(day.validatedAt);
  const waiting = closed.filter((t) => !t.validated).length;
  const someTie = standings.some((r) => r.ties > 0);
  const rounds = [...new Set(tables.map((t) => t.round))];
  return (
    <div className="pc">
      <p className={`pc-status ${validated ? "ok" : ""}`}>
        {validated ? (
          <><b>Oficial.</b> Todas as mesas foram validadas pelo organizador e já somam no placar.</>
        ) : (
          <>
            <b>Parcial.</b> {openTables ? `${openTables} ${openTables === 1 ? "mesa ainda em andamento" : "mesas ainda em andamento"}. ` : ""}
            {waiting ? `${waiting} ${waiting === 1 ? "mesa encerrada aguarda" : "mesas encerradas aguardam"} a validação do organizador. ` : ""}
          </>
        )}
      </p>

      {rounds.map((round) => (
        <div key={round} className="pc-round">
          <h3>{round}ª partida</h3>
          <div className="pc-tables">
            {tables.filter((t) => t.round === round).map((t) => {
              const card = (
                <>
                  <span className="pc-thead">
                    <b>Mesa {t.tableNumber}</b>
                    <em className={`pc-state ${t.validated ? "validada" : t.state}`}>{t.validated ? "Validada" : t.isVoid && t.state !== "aguardando" ? "Não conta" : t.state === "encerrada" ? (t.submitted ? "Aguarda validação" : "Encerrada") : STATE[t.state]}</em>
                  </span>
                  <ol>
                    {t.players.map((p) => (
                      <li key={p.playerId} className={`${p.out ? "out" : ""} ${p.playerId === meId ? "me" : ""} ${p.playerId === t.winnerId ? "win" : ""}`}>
                        <span>{p.name.split(" ")[0]}{p.playerId === t.winnerId ? " ★" : ""}</span>
                        <b>{t.tied.includes(p.playerId) ? "empate · " : ""}{num(p.vp)} VP</b>
                      </li>
                    ))}
                  </ol>
                </>
              );
              return links ? (
                <Link key={t.tableNumber} className="pc-table" href={`/mesa/${day.id}/${t.round}/${t.tableNumber}`}>{card}</Link>
              ) : (
                <div key={t.tableNumber} className="pc-table">{card}</div>
              );
            })}
          </div>
        </div>
      ))}

      <h3>Soma do dia {validated ? "" : "(parcial)"}</h3>
      {standings.length === 0 ? (
        <p className="faint">A soma aparece quando a primeira mesa encerrar.</p>
      ) : (
        <div className="lb-table-wrap">
          <table className="lb-table pc-sum">
            <thead>
              <tr><th>#</th><th>Jogador</th><th>Mesas</th><th>GW</th>{someTie && <th>Empates</th>}<th>VP</th><th>TP</th></tr>
            </thead>
            <tbody>
              {standings.map((r, i) => (
                <tr key={r.playerId} className={`${i === 0 ? "first" : ""} ${r.playerId === meId ? "me" : ""}`}>
                  <td className={`pos ${i === 0 ? "p1" : ""}`}>{i + 1}</td>
                  <td>{r.name}</td>
                  <td>{num(r.tables)}</td>
                  <td>{r.gw}</td>
                  {someTie && <td>{r.ties}</td>}
                  <td>{num(r.vp)}</td>
                  <td>{num(r.tp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="faint pc-foot">Mesas em jogo mostram o VP das eliminações até agora; a soma do dia conta só as mesas encerradas. ★ venceu a mesa.</p>
    </div>
  );
}
