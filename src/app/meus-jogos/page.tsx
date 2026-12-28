import Link from "next/link";
import { isProtected } from "@/lib/access";
import { firebaseConfig } from "@/lib/firebaseConfig";
import { mailEnabled } from "@/lib/mail";
import { requirePlayer } from "@/lib/auth";
import { MONTHS, WEEKDAYS, capitalize, todayIso, weekday } from "@/lib/dates";
import { deckChangeRequestRows, playerDecks, playerHistory } from "@/lib/queries";
import { DeckPicker, type DeckOption } from "./DeckPicker";
import { FillAll } from "./FillAll";

const vp1 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const tpFmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));

export default async function MeusJogosPage({ searchParams }: { searchParams: Promise<{ ok?: string; depois?: string }> }) {
  const player = await requirePlayer();
  const { ok, depois } = await searchParams;
  const [history, decks, requests, protectedAccount] = await Promise.all([
    playerHistory(player.id),
    playerDecks(player.id),
    deckChangeRequestRows({ playerId: player.id, status: "pendente" }),
    isProtected(player.id),
  ]);
  const pendingByResult = new Map(requests.map((r) => [r.req.resultId, { id: r.req.id, toName: r.toName }]));
  const year = todayIso().slice(0, 4);
  const season = history.filter((h) => h.date.startsWith(year));
  const missing = history.filter((h) => !h.deckVersionId);

  // Opções: a versão mais nova de cada deck primeiro; versões antigas depois.
  const options: DeckOption[] = decks.flatMap(({ deck, versions }) =>
    versions.map((v, i) => ({ id: v.id, label: versions.length > 1 ? `${deck.name} · v${v.version}${i === 0 ? " (atual)" : ""}` : deck.name })),
  );
  const lastUsed = history.find((h) => h.deckVersionId);
  const suggestion = lastUsed ? options.find((o) => o.id === lastUsed.deckVersionId) : options[0];

  const sum = (k: "tables" | "gw" | "vp" | "tp") => season.reduce((n, h) => n + h[k], 0);

  return (
    <div className="mj">
      <div className="lb-head">
        <div>
          <h1>Meus jogos</h1>
          <p className="lb-sub">O organizador lança mesas, VP e GW. Aqui você diz com qual deck jogou em cada dia. Depois de confirmado, o deck fica travado.</p>
          <p><Link href="/meus-decks#subir" className="btn-ghost">Subir um deck</Link></p>
        </div>
      </div>

      {!protectedAccount && (
        <Link href="/minha-conta/acesso" className="notice">
          <span>
            <strong>Escolha como entrar.</strong> Use a digital, o rosto ou o PIN, ou crie uma senha sua, sem precisar de código.
          </span>
          <span className="arrow">→</span>
        </Link>
      )}

      {protectedAccount && !player.emailHash && (mailEnabled() || firebaseConfig) && (
        <Link href="/minha-conta/acesso#email" className="notice">
          <span>
            <strong>Cadastre seu e-mail de recuperação.</strong> Com ele, você volta para a conta sozinho se perder o aparelho.
          </span>
          <span className="arrow">→</span>
        </Link>
      )}

      {ok === "preenchidos" && !depois && <p className="ok">Pronto, todos os dias estão com deck.</p>}
      {ok === "preenchidos" && depois && (
        <p className="ok">
          Pronto. {depois === "1" ? "1 dia ficou" : `${depois} dias ficaram`} sem deck porque essa versão é de depois da mesa: escolha o deck desse dia abaixo, e o organizador confere.
        </p>
      )}

      {decks.length === 0 ? (
        <Link href="/meus-decks#subir" className="notice">
          <span>
            <strong>Suba o seu deck primeiro.</strong> Depois é só escolher aqui com qual jogou em cada dia.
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
              <FillAll versionId={suggestion.id} label={suggestion.label} count={missing.length} />
            )}
          </div>
        )
      )}

      <div className="lb-stats">
        <div className="stat"><span className="label">Dias jogados em {year}</span><strong>{season.length}</strong></div>
        <div className="stat"><span className="label">Mesas</span><strong>{sum("tables")}</strong></div>
        <div className="stat"><span className="label">GW</span><strong>{sum("gw")}</strong></div>
        <div className="stat"><span className="label">VP</span><strong>{vp1(sum("vp"))}</strong></div>
        <div className="stat"><span className="label" title="Tournament Points: pela colocação em VP em cada mesa">TP</span><strong>{tpFmt(sum("tp"))}</strong></div>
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
                    <span className="mj-place">{capitalize(WEEKDAYS[weekday(h.date)])}{h.location ? ` · ${h.location}` : ""}{!h.validatedAt && <em className="pd-tag">parcial · aguardando validação</em>}</span>
                    <span className="mj-nums">
                      <b>{h.tables}</b> {h.tables === 1 ? "mesa" : "mesas"} · <b>{vp1(h.vp)}</b> VP · <b className={h.gw ? "gw" : ""}>{h.gw}</b> GW{h.tp ? <> · <b>{tpFmt(h.tp)}</b> TP</> : null}
                    </span>
                  </div>
                  {decks.length > 0 ? (
                    <DeckPicker
                      resultId={h.resultId}
                      dateLabel={`${Number(h.date.slice(8))} de ${MONTHS[Number(h.date.slice(5, 7)) - 1]}`}
                      value={h.deckVersionId}
                      options={options}
                      pending={pendingByResult.get(h.resultId) ?? null}
                    />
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
