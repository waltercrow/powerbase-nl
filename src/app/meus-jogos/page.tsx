import Link from "next/link";
import { fillMissingDecks } from "@/app/actions/decks";
import { requirePlayer } from "@/lib/auth";
import { MONTHS, WEEKDAYS, capitalize, todayIso, weekday } from "@/lib/dates";
import { playerDecks, playerHistory } from "@/lib/queries";
import { DeckPicker, type DeckOption } from "./DeckPicker";

const vp1 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default async function MeusJogosPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const player = await requirePlayer();
  const { ok } = await searchParams;
  const [history, decks] = await Promise.all([playerHistory(player.id), playerDecks(player.id)]);
  const year = todayIso().slice(0, 4);
  const season = history.filter((h) => h.date.startsWith(year));
  const missing = history.filter((h) => !h.deckVersionId);

  // Opções: a versão mais nova de cada deck primeiro; versões antigas depois.
  const options: DeckOption[] = decks.flatMap(({ deck, versions }) =>
    versions.map((v, i) => ({ id: v.id, label: versions.length > 1 ? `${deck.name} · v${v.version}${i === 0 ? " (atual)" : ""}` : deck.name })),
  );
  const lastUsed = history.find((h) => h.deckVersionId);
  const suggestion = lastUsed ? options.find((o) => o.id === lastUsed.deckVersionId) : options[0];

  const sum = (k: "tables" | "gw" | "vp") => season.reduce((n, h) => n + h[k], 0);

  return (
    <div className="mj">
      <div className="lb-head">
        <div>
          <h1>Meus jogos</h1>
          <p className="lb-sub">O organizador lança mesas, VP e GW. Aqui você diz com qual deck jogou em cada dia.</p>
        </div>
      </div>

      {ok === "preenchidos" && <p className="ok">Pronto, todos os dias estão com deck.</p>}

      {decks.length === 0 ? (
        <Link href="/meus-decks" className="notice">
          <span>
            <strong>Importe seu deck primeiro.</strong> Depois é só escolher aqui com qual jogou em cada dia.
          </span>
          <span className="arrow">→</span>
        </Link>
      ) : (
        missing.length > 0 && (
          <div className="notice mj-missing">
            <span>
              <strong>
                {missing.length === 1 ? "1 dia sem deck." : `${missing.length} dias sem deck.`}
              </strong>{" "}
              Sem o deck, o jogo não conta nas estatísticas de decks.
            </span>
            {suggestion && (
              <form action={fillMissingDecks}>
                <input type="hidden" name="deckVersionId" value={suggestion.id} />
                <button type="submit">Usar {suggestion.label} em {missing.length === 1 ? "ele" : "todos"}</button>
              </form>
            )}
          </div>
        )
      )}

      <div className="lb-stats">
        <div className="stat"><span className="label">Dias jogados em {year}</span><strong>{season.length}</strong></div>
        <div className="stat"><span className="label">Mesas</span><strong>{sum("tables")}</strong></div>
        <div className="stat"><span className="label">GW</span><strong>{sum("gw")}</strong></div>
        <div className="stat"><span className="label">VP</span><strong>{vp1(sum("vp"))}</strong></div>
      </div>

      {history.length === 0 ? (
        <div className="lb-empty">Nenhum resultado lançado ainda. Depois do seu primeiro dia de jogo, ele aparece aqui.</div>
      ) : (
        <section className="mj-month">
            <ul>
              {history.map((h) => (
                <li key={h.resultId} className={h.deckVersionId ? "" : "pending"}>
                  <div className="mj-date">
                    <strong>{Number(h.date.slice(8))}</strong>
                    <small>{MONTHS[Number(h.date.slice(5, 7)) - 1].slice(0, 3)} {h.date.slice(2, 4)}</small>
                  </div>
                  <div className="mj-info">
                    <span className="mj-place">{capitalize(WEEKDAYS[weekday(h.date)])}{h.location ? ` · ${h.location}` : ""}</span>
                    <span className="mj-nums">
                      <b>{h.tables}</b> {h.tables === 1 ? "mesa" : "mesas"} · <b>{vp1(h.vp)}</b> VP · <b className={h.gw ? "gw" : ""}>{h.gw}</b> GW
                    </span>
                  </div>
                  {decks.length > 0 ? (
                    <DeckPicker resultId={h.resultId} value={h.deckVersionId} options={options} />
                  ) : (
                    <span className="faint">Sem decks importados</span>
                  )}
                </li>
              ))}
            </ul>
        </section>
      )}
    </div>
  );
}
