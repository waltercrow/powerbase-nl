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

export function DeckList({ cards }: { cards: DeckCard[] }) {
  const crypt = cards.filter((c) => c.kind === "Crypt").sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const groups = new Map<string, DeckCard[]>();
  for (const c of cards.filter((c) => c.kind === "Library")) {
    const t = c.types.join(" / ") || "Outros";
    groups.set(t, [...(groups.get(t) ?? []), c]);
  }
  const ordered = [...groups.entries()].sort(
    ([a], [b]) => (TYPE_ORDER.indexOf(a) + 1 || 99) - (TYPE_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b),
  );
  const sum = (list: DeckCard[]) => list.reduce((n, c) => n + c.count, 0);

  return (
    <div>
      <h4>Cripta ({sum(crypt)})</h4>
      <ul>
        {crypt.map((c) => (
          <li key={c.id}>{c.count}× {c.name}</li>
        ))}
      </ul>
      <h4>Biblioteca ({sum(cards.filter((c) => c.kind === "Library"))})</h4>
      <div className="deck-columns">
        {ordered.map(([type, list]) => (
          <div key={type}>
            <strong>{TYPE_PT[type] ?? type} ({sum(list)})</strong>
            <ul>
              {list.sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                <li key={c.id}>{c.count}× {c.name}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
