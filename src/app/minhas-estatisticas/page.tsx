import Link from "next/link";
import { requirePlayer } from "@/lib/auth";
import { computeMyStats, type Line } from "@/lib/myStats";
import { loadMyStats } from "@/lib/myStatsData";
import { parsePeriod } from "@/lib/period";
import { TEST_SEASON } from "@/lib/season";
import { bloodStreaks, winMethodCounts } from "@/lib/streaks";
import { WIN_METHODS } from "@/lib/winMethods";

export const metadata = { title: "Minhas estatísticas · Powerbase NL" };
export const dynamic = "force-dynamic";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const num = (x: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Barras no estilo do meta do playgroup: quanto você jogou com cada um e quanto venceu. */
function Bars({ rows, base, empty, unit = "das mesas" }: { rows: Line[]; base: number; empty: string; unit?: string }) {
  if (!rows.length) return <p className="faint">{empty}</p>;
  return (
    <ul className="mk-meta ms-bars">
      {rows.map((r) => (
        <li key={r.key}>
          <b title={r.label}>{r.label}</b>
          <div className="bar" title={`${pct(r.share)} ${unit}`}><i style={{ width: pct(r.share) }} /></div>
          <span className="dim">{r.tables} {r.tables === 1 ? "mesa" : "mesas"}</span>
          <span className={r.tables >= 3 ? (r.winRate > base ? "up" : r.winRate < base ? "down" : "") : "dim"} title={`${num(r.avgVp)} VP por mesa${r.extra ? ` · ${r.extra}` : ""}`}>
            {pct(r.winRate)} vit.
          </span>
          <small className="ms-sub">{num(r.avgVp)} VP/mesa{r.extra ? ` · ${r.extra}` : ""}</small>
        </li>
      ))}
    </ul>
  );
}

export default async function MinhasEstatisticasPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const player = await requirePlayer();
  const sp = await searchParams;
  const period = parsePeriod(sp.periodo);
  const { days, tables, names } = await loadMyStats(player.id, period);
  const s = computeMyStats(days, tables, (id) => names.get(id) ?? "?");
  const streaks = bloodStreaks(tables);
  const how = winMethodCounts(tables);
  const won = tables.filter((t) => t.won).length;
  const thisYear = new Date().getFullYear();
  const seasons = Array.from({ length: Math.max(1, Math.max(thisYear, TEST_SEASON + 1) - TEST_SEASON + 1) }, (_, i) => String(TEST_SEASON + i)).reverse();
  const ok = s.insights.filter((i) => i.kind === "ok");
  const warn = s.insights.filter((i) => i.kind === "warn");

  return (
    <div className="ms">
      <div className="lb-head">
        <div>
          <h1>Minhas estatísticas</h1>
          <p className="lb-sub">Seus decks cruzados com as mesas que você jogou: o que está funcionando, o que está travando e contra quem.</p>
        </div>
      </div>
      <nav className="ms-periods" aria-label="Período">
        {seasons.map((y) => (
          <Link key={y} href={`/minhas-estatisticas?periodo=${y}`} className={period.key === y ? "on" : undefined}>Temporada {y}</Link>
        ))}
        <Link href="/minhas-estatisticas?periodo=tudo" className={period.key === "tudo" ? "on" : undefined}>Todos os tempos</Link>
      </nav>

      {s.total.tables === 0 ? (
        <div className="lb-empty">
          Ainda não há mesas suas validadas em {period.label.toLowerCase()}. As estatísticas aparecem depois que o organizador validar o seu primeiro dia de jogo. Para cruzar com os decks, escolha o deck de cada dia em <Link href="/meus-jogos">Meus jogos</Link> e marque o arquétipo em <Link href="/meus-decks">Meus decks</Link>.
        </div>
      ) : (
        <>
          <div className="ms-kpis">
            <div><small>Dias</small><b>{s.total.days}</b></div>
            <div><small>Mesas</small><b>{num(s.total.tables)}</b></div>
            <div><small>Vitória</small><b>{pct(s.total.winRate)}</b><span>{s.total.gw} GW</span></div>
            <div><small>VP por mesa</small><b>{num(s.total.avgVp)}</b><span>{num(s.total.vp)} VP</span></div>
            <div><small>Últimos {s.form.days} dias</small><b className={s.form.winRate > s.total.winRate ? "up" : s.form.winRate < s.total.winRate ? "down" : ""}>{pct(s.form.winRate)}</b><span>de vitória</span></div>
          </div>

          <div className="ms-grid2">
            <section className="panel ms-ins ok">
              <h3>O que está funcionando</h3>
              {ok.length ? <ul>{ok.map((i) => <li key={i.text}>{i.text}</li>)}</ul> : <p className="faint">Ainda sem um destaque claro. Com 3 mesas ou mais por deck, arquétipo ou lugar, os pontos fortes aparecem aqui.</p>}
            </section>
            <section className="panel ms-ins warn">
              <h3>O que está travando</h3>
              {warn.length ? <ul>{warn.map((i) => <li key={i.text}>{i.text}</li>)}</ul> : <p className="faint">Nada travando por enquanto.</p>}
            </section>
          </div>

          <section className="panel ms-blood">
            <h3>Sede de sangue <small>sequências nas mesas da tela Jogar</small></h3>
            <div className="ms-blood-grid">
              <div>
                <span>Vitórias seguidas</span>
                <strong>{streaks.wins.best}</strong>
                <small>{streaks.wins.current > 0 ? `atual: ${streaks.wins.current}` : "sem sequência agora"}</small>
              </div>
              <div>
                <span>Mesas seguidas sem ser eliminado</span>
                <strong>{streaks.survived.best}</strong>
                <small>{streaks.survived.current > 0 ? `atual: ${streaks.survived.current}` : "sem sequência agora"}</small>
              </div>
            </div>
          </section>

          <section className="panel ms-how">
            <h3>Como você vence <small>{won} {won === 1 ? "mesa vencida" : "mesas vencidas"} na tela Jogar</small></h3>
            {won === 0 ? (
              <p className="faint">Aparece quando você vencer uma mesa. Ao encerrar, marque na tela da mesa se foi por bleed, combate, voto ou tempo.</p>
            ) : (
              <ul className="mk-meta ms-bars">
                {[...WIN_METHODS.map((m) => ({ key: m.key, label: m.label })), { key: "", label: "Não marcado" }]
                  .filter((m) => how.get(m.key))
                  .map((m) => (
                    <li key={m.key || "none"}>
                      <b>{m.label}</b>
                      <div className="bar"><i style={{ width: pct((how.get(m.key) ?? 0) / won) }} /></div>
                      <span className="dim">{how.get(m.key)} {how.get(m.key) === 1 ? "mesa" : "mesas"}</span>
                      <span>{pct((how.get(m.key) ?? 0) / won)}</span>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          <section className="panel ms-time">
            <h3>Seu tempo de mesa <small>só mesas com relógio</small></h3>
            {s.timing.clocked === 0 ? (
              <p className="faint">Aparece quando você jogar mesas usando o relógio da tela Jogar. O site guarda a hora de cada eliminação e monta o diagnóstico daqui.</p>
            ) : (
              <>
                <div className="ms-kpis ms-kpis-sm">
                  <div><small>Mesas com relógio</small><b>{s.timing.clocked}</b><span>{s.timing.avgTable != null ? `~${Math.round(s.timing.avgTable)} min cada` : ""}</span></div>
                  <div><small>Chegou até o fim</small><b>{s.timing.survivedRate != null ? pct(s.timing.survivedRate) : "—"}</b><span>{s.timing.ousted} eliminações</span></div>
                  <div><small>Quando sai</small><b>{s.timing.avgOut != null ? `${Math.round(s.timing.avgOut)} min` : "—"}</b><span>de jogo, em média</span></div>
                  <div><small>Primeiro VP</small><b>{s.timing.avgFirstVp != null ? `${Math.round(s.timing.avgFirstVp)} min` : "—"}</b><span>de jogo, em média</span></div>
                  <div><small>Do 1º VP ao GW</small><b>{s.timing.avgClose != null ? `${Math.round(s.timing.avgClose)} min` : "—"}</b><span>nas mesas que venceu</span></div>
                </div>
                {s.timing.ousted > 0 && (
                  <div className="ms-phases" aria-label="Em que parte da partida você foi eliminado">
                    {(["early", "mid", "late"] as const).map((k) =>
                      s.timing.phases[k] ? (
                        <span key={k} className={k} style={{ flex: s.timing.phases[k] }}>
                          {k === "early" ? "Começo" : k === "mid" ? "Meio" : "Fim"} · {s.timing.phases[k]}
                        </span>
                      ) : null,
                    )}
                  </div>
                )}
                {s.timing.notes.length > 0 ? (
                  <ul className="ms-tnotes">{s.timing.notes.map((n) => <li key={n.text} className={n.kind}>{n.text}</li>)}</ul>
                ) : (
                  <p className="faint">Com 3 mesas ou mais com relógio, o diagnóstico aparece aqui.</p>
                )}
              </>
            )}
          </section>

          <div className="ms-grid2">
            <section className="panel">
              <h3>Meu meta <small>seus decks</small></h3>
              <Bars rows={s.decks} base={s.total.winRate} empty="Escolha o deck de cada dia em Meus jogos." unit="das suas mesas" />
              <p className="faint mk-foot">Quanto das suas mesas foi com cada deck e quanto ele venceu. Verde fica acima da sua média de {pct(s.total.winRate)}; vermelho, abaixo.</p>
            </section>
            <section className="panel">
              <h3>Contra cada arquétipo</h3>
              <Bars rows={s.versus.slice(0, 8)} base={s.total.winRate} empty="Aparece quando os oponentes das suas mesas tiverem o arquétipo do deck marcado." unit="das mesas com esse arquétipo" />
              <p className="faint mk-foot">Mesas em que pelo menos um oponente jogava o arquétipo, e quanto você venceu nelas. Só conta mesas lançadas pelo sorteio do site.</p>
            </section>
          </div>

          <div className="ms-grid2">
            <section className="panel">
              <h3>Por lugar na mesa</h3>
              <Bars rows={s.seats} base={s.total.winRate} empty="Aparece quando as mesas forem sorteadas pelo site." unit="das mesas nesse lugar" />
            </section>
            <section className="panel">
              <h3>Predadores e presas</h3>
              <div className="ms-pp">
                <div>
                  <small>Quem mais te eliminou</small>
                  {s.nemesis.length ? <ol>{s.nemesis.map((n) => <li key={n.playerId}><Link href={`/jogadores/${n.playerId}`}>{n.name}</Link> <b>{n.n}×</b></li>)}</ol> : <p className="faint">Ninguém ainda.</p>}
                </div>
                <div>
                  <small>Quem você mais eliminou</small>
                  {s.prey.length ? <ol>{s.prey.map((n) => <li key={n.playerId}><Link href={`/jogadores/${n.playerId}`}>{n.name}</Link> <b>{n.n}×</b></li>)}</ol> : <p className="faint">Ninguém ainda.</p>}
                </div>
              </div>
              <p className="faint mk-foot">Vem das eliminações marcadas na tela da mesa.</p>
            </section>
          </div>
          <p className="faint ms-note">Só contam dias validados pelo organizador. Esta página é só sua: ninguém mais vê esses números.</p>
        </>
      )}
    </div>
  );
}
