import { Avatar } from "@/components/Avatar";
import { nameList } from "@/lib/seating";
import type { RecapEvent } from "@/lib/tableRecap";

type Person = { playerId: number; name: string; photo?: number };

/** Resumo da partida validada: a linha do tempo da mesa, do começo ao vencedor. */
export function Recap({ events, people, duration, hour, nameOf, vpOf }: { events: (RecapEvent & { pos: number })[]; people: Person[]; duration: string | null; hour: (ms: number) => string; nameOf: (id: number) => string; vpOf: (id: number) => string }) {
  const face = (id: number | null) => {
    const p = people.find((x) => x.playerId === id);
    return p ? <Avatar playerId={p.playerId} name={p.name} version={p.photo} size={34} /> : <span className="rc-dot" aria-hidden="true" />;
  };
  const outs = events.filter((e) => e.kind === "eliminado").length;
  return (
    <section className="panel rc">
      <h3>Resumo da partida</h3>
      <p className="muted">
        {duration ? `${duration} de jogo · ` : ""}
        {outs} {outs === 1 ? "eliminação" : "eliminações"}
      </p>
      <div className="rc-bar" aria-hidden="true">
        {events.map((e, i) => (
          <i key={i} className={e.kind} style={{ left: `${e.pos}%` }} />
        ))}
      </div>
      <ol>
        {events.map((e, i) => (
          <li key={i} className={e.kind}>
            <time>{hour(e.at)}</time>
            {face(e.kind === "eliminado" || e.kind === "withdraw" ? e.playerId : e.kind === "fim" ? e.winner : null)}
            <span>
              {e.kind === "inicio" && "A partida começou"}
              {e.kind === "eliminado" && (e.by != null ? <><b>{nameOf(e.by)}</b> eliminou <b>{nameOf(e.playerId)}</b></> : <><b>{nameOf(e.playerId)}</b> foi eliminado, e ninguém levou o VP</>)}
              {e.kind === "withdraw" && <><b>{nameOf(e.playerId)}</b> saiu com Withdraw e levou ½ VP</>}
              {e.kind === "fim" && (e.winner != null ? <><b>{nameOf(e.winner)}</b> venceu a mesa com {vpOf(e.winner)} VP</> : e.tied.length ? <>Empate entre <b>{nameList(e.tied.map(nameOf))}</b></> : "A partida terminou sem vencedor")}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
