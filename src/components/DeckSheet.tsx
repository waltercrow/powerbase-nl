import type { CryptInfo } from "@/lib/cardInfo";
import type { DeckCard } from "@/lib/krcg";

const TYPE_ORDER = ["Master", "Action", "Action Modifier", "Political Action", "Ally", "Retainer", "Equipment", "Reaction", "Combat", "Event", "Conviction", "Power"];
const TYPE_PT: Record<string, string> = {
  Master: "Master",
  Action: "Ação",
  "Action Modifier": "Modificador de ação",
  "Political Action": "Ação política",
  Ally: "Aliado",
  Retainer: "Retainer",
  Equipment: "Equipamento",
  Reaction: "Reação",
  Combat: "Combate",
  Event: "Evento",
  Conviction: "Convicção",
  Power: "Poder",
};

const sum = (list: DeckCard[]) => list.reduce((n, c) => n + c.count, 0);

/** Disciplinas no padrão do jogo: inferior em minúsculas, superior em MAIÚSCULAS e negrito. */
function Disciplines({ list }: { list: string[] }) {
  const sorted = [...list].sort((a, b) => Number(a === a.toUpperCase()) - Number(b === b.toUpperCase()) || a.localeCompare(b, "en", { sensitivity: "base" }));
  return (
    <>
      {sorted.map((d) => (d === d.toUpperCase() ? <b key={d}>{d}</b> : <span key={d}>{d}</span>))}
    </>
  );
}

/** Nome da carta; com a imagem do KRCG, ela aparece ao passar o mouse. */
function CardName({ name, img }: { name: string; img?: string }) {
  if (!img) return <>{name}</>;
  return (
    <span className="card-name" tabIndex={0}>
      {name}
      <img className="card-pop" src={img} alt={name} loading="lazy" />
    </span>
  );
}

/** Decklist completa: cripta em tabela e biblioteca agrupada por tipo. */
export function DeckSheet({ cards, info }: { cards: DeckCard[]; info: Map<number, CryptInfo> }) {
  const crypt = cards
    .filter((c) => c.kind === "Crypt")
    .sort((a, b) => (info.get(b.id)?.capacity ?? 0) - (info.get(a.id)?.capacity ?? 0) || b.count - a.count || a.name.localeCompare(b.name));
  const groups = new Map<string, DeckCard[]>();
  for (const c of cards.filter((c) => c.kind === "Library")) {
    const t = c.types.join(" / ") || "Outros";
    groups.set(t, [...(groups.get(t) ?? []), c]);
  }
  const ordered = [...groups.entries()].sort(
    ([a], [b]) => (TYPE_ORDER.indexOf(a) + 1 || 99) - (TYPE_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b),
  );
  const hasInfo = crypt.some((c) => info.has(c.id));

  return (
    <div className="deck-sheet">
      <table className="crypt">
        <thead>
          <tr>
            <th className="n" />
            <th>Cripta ({sum(crypt)})</th>
            {hasInfo && <th className="c">Grupo</th>}
            {hasInfo && <th className="c">Cap.</th>}
            {hasInfo && <th>Disciplinas</th>}
          </tr>
        </thead>
        <tbody>
          {crypt.map((c) => {
            const i = info.get(c.id);
            return (
              <tr key={c.id}>
                <td className="n">{c.count}×</td>
                <td className="name"><CardName name={c.name} img={i?.img} /></td>
                {hasInfo && <td className="c dim">{i?.group ? `G${i.group}` : ""}</td>}
                {hasInfo && <td className="c">{i?.capacity ?? ""}</td>}
                {hasInfo && <td className="disc">{i && <Disciplines list={i.disciplines} />}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="lib-title">Biblioteca ({sum(cards.filter((c) => c.kind === "Library"))})</p>
      <div className="lib-cols">
        {ordered.map(([type, list]) => (
          <div key={type} className="lib-group">
            <h4>
              {TYPE_PT[type] ?? type} ({sum(list)})
            </h4>
            <ul>
              {[...list]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((c) => (
                  <li key={c.id}>
                    <span className="n">{c.count}</span> <CardName name={c.name} img={info.get(c.id)?.img} />
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
