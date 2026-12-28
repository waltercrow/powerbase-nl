import Link from "next/link";
import { validateDay } from "@/app/actions/validation";
import { ActionForm } from "@/components/ActionForm";
import { nameList } from "@/lib/seating";
import type { PartialTable } from "@/lib/dayPartial";

const num = (n: number) => String(n).replace(".", ",");

/** Fechar o dia: mostra o que vai contar, o que foi aberto por engano e o que ainda falta encerrar, e publica de uma vez. */
export function CloseDay({ dayId, tables }: { dayId: number; tables: PartialTable[] }) {
  const todo = tables.filter((t) => !t.validated);
  const count = todo.filter((t) => t.state === "encerrada" && !t.isVoid);
  const drop = todo.filter((t) => t.isVoid);
  const open = todo.filter((t) => t.state !== "encerrada" && !t.isVoid);
  const key = (t: PartialTable) => `${t.round}-${t.tableNumber}`;
  const line = (t: PartialTable) => (
    <span>
      <b>{t.round}ª partida, mesa {t.tableNumber}{t.minutes != null ? ` · ${t.minutes < 1 ? "menos de 1 min" : `${t.minutes} min`}` : ""}</b>
      <small>
        {t.players.length ? t.players.map((p) => `${p.name.split(" ")[0]} ${num(p.vp)} VP`).join(" · ") : "Ninguém sentado"}
        {t.state === "encerrada" && !t.isVoid ? ` · ${t.winnerId ? `venceu ${t.players.find((p) => p.playerId === t.winnerId)?.name.split(" ")[0]}` : t.tied.length ? `empate entre ${nameList(t.players.filter((p) => t.tied.includes(p.playerId)).map((p) => p.name.split(" ")[0]))}` : "ninguém venceu"}` : ""}
      </small>
    </span>
  );
  return (
    <ActionForm action={validateDay} submitLabel="Publicar os pontos no leaderboard" className="dy-close">
      <input type="hidden" name="gameDayId" value={dayId} />
      {count.length > 0 && (
        <>
          <h3>Vão contar ({count.length})</h3>
          <ul className="dy-queue">
            {count.map((t) => (
              <li key={key(t)}>
                <input type="checkbox" name="count" value={key(t)} defaultChecked aria-label={`Contar a ${t.round}ª partida, mesa ${t.tableNumber}`} />
                {line(t)}
                <Link className="btn-ghost" href={`/mesa/${dayId}/${t.round}/${t.tableNumber}`}>Conferir ou corrigir</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {drop.length > 0 && (
        <>
          <h3>Abertas por engano ({drop.length})</h3>
          <p className="faint">Não começaram ou tiveram menos de 1 minuto de jogo. Serão apagadas ao publicar. Desmarque para manter.</p>
          <ul className="dy-queue">
            {drop.map((t) => (
              <li key={key(t)}>
                <input type="checkbox" name="drop" value={key(t)} defaultChecked aria-label={`Apagar a ${t.round}ª partida, mesa ${t.tableNumber}`} />
                {line(t)}
                <Link className="btn-ghost" href={`/mesa/${dayId}/${t.round}/${t.tableNumber}`}>Abrir</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {open.length > 0 && (
        <>
          <h3>Ainda sem resultado ({open.length})</h3>
          <p className="faint">Não contam enquanto não forem encerradas. As outras mesas podem ser publicadas agora.</p>
          <ul className="dy-queue">
            {open.map((t) => (
              <li key={key(t)}>
                {line(t)}
                <Link className="btn-ghost" href={`/mesa/${dayId}/${t.round}/${t.tableNumber}`}>Encerrar ou cancelar</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {!todo.length && <p className="faint">Ainda não há mesas neste dia.</p>}
    </ActionForm>
  );
}
