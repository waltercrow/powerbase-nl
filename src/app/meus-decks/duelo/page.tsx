import Link from "next/link";
import { desc, eq, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { RatingSpark } from "@/components/RatingSpark";
import { requirePlayer } from "@/lib/auth";
import { deckRowsForPeriod } from "@/lib/queries";
import { parsePeriod } from "@/lib/period";
import { loadDeckRatings } from "@/lib/deckStrengthData";
import { winnerOf } from "@/lib/tally";

export const metadata = { title: "Duelo de decks · Powerbase NL" };
export const dynamic = "force-dynamic";

const pct = (n: number) => `${Math.round(n * 100)}%`;
const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** Duelo de decks: dois decks do playgroup lado a lado, com o confronto direto nas mesas. */
export default async function DueloPage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const me = await requirePlayer();
  const sp = await searchParams;
  const db = await getDb();
  const [decks, rows, ratings] = await Promise.all([
    db
      .select({ id: schema.decks.id, name: schema.decks.name, archetype: schema.decks.archetype, isPrivate: schema.decks.isPrivate, playerId: schema.players.id, playerName: schema.players.name })
      .from(schema.decks)
      .innerJoin(schema.players, eq(schema.players.id, schema.decks.playerId))
      .where(eq(schema.players.active, true))
      .orderBy(schema.players.name, schema.decks.name),
    deckRowsForPeriod(parsePeriod("tudo")),
    loadDeckRatings(),
  ]);
  const a = decks.find((d) => String(d.id) === sp.a) ?? decks.find((d) => d.playerId === me.id);
  const b = decks.find((d) => String(d.id) === sp.b && d.id !== a?.id);

  const statsOf = (deckId: number) => {
    const r = rows.filter((x) => x.deckId === deckId);
    const tables = r.reduce((n, x) => n + x.tables, 0);
    const gw = r.reduce((n, x) => n + x.gw, 0);
    const vp = r.reduce((n, x) => n + x.vp, 0);
    return { days: r.length, tables, gw, vp, winRate: tables ? gw / tables : 0, avgVp: tables ? vp / tables : 0 };
  };

  // Confronto direto: mesas validadas em que os dois decks sentaram juntos.
  let h2h = { tables: 0, aAhead: 0, bAhead: 0, even: 0 };
  let cards: { a: Map<string, number>; b: Map<string, number> } | null = null;
  if (a && b) {
    const [seats, clocks, results, versions] = await Promise.all([
      db.select().from(schema.tableSeats),
      db.select().from(schema.tableClocks).where(isNotNull(schema.tableClocks.validatedAt)),
      db
        .select({ gameDayId: schema.results.gameDayId, playerId: schema.results.playerId, deckId: schema.deckVersions.deckId })
        .from(schema.results)
        .innerJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId)),
      db.select().from(schema.deckVersions).orderBy(desc(schema.deckVersions.version)),
    ]);
    const deckOf = new Map(results.map((r) => [`${r.gameDayId}-${r.playerId}`, r.deckId]));
    for (const c of clocks) {
      const ts = seats.filter((s) => s.gameDayId === c.gameDayId && s.round === c.round && s.tableNumber === c.tableNumber);
      const sa = ts.find((s) => deckOf.get(`${s.gameDayId}-${s.playerId}`) === a.id);
      const sb = ts.find((s) => deckOf.get(`${s.gameDayId}-${s.playerId}`) === b.id);
      if (!sa || !sb || ts.some((s) => s.vp == null)) continue;
      const w = winnerOf(ts, c.championId);
      h2h.tables += 1;
      if (w === sa.playerId || (w !== sb.playerId && (sa.vp ?? 0) > (sb.vp ?? 0))) h2h.aAhead += 1;
      else if (w === sb.playerId || (sb.vp ?? 0) > (sa.vp ?? 0)) h2h.bAhead += 1;
      else h2h.even += 1;
    }
    const canSee = (d: typeof a) => !d.isPrivate || d.playerId === me.id || me.isOrganizer;
    if (canSee(a) && canSee(b)) {
      const latest = (deckId: number) => {
        const v = versions.find((x) => x.deckId === deckId);
        return new Map((v?.cards ?? []).map((c) => [c.name, c.count]));
      };
      cards = { a: latest(a.id), b: latest(b.id) };
    }
  }

  const Pick = ({ name, value }: { name: "a" | "b"; value?: number }) => (
    <select name={name} defaultValue={value ?? ""} required>
      <option value="">Escolha um deck</option>
      {decks.map((d) => (
        <option key={d.id} value={d.id}>
          {d.playerName.split(" ")[0]} · {d.name}
        </option>
      ))}
    </select>
  );

  const Side = ({ d }: { d: NonNullable<typeof a> }) => {
    const s = statsOf(d.id);
    const r = ratings.get(d.id);
    return (
      <div className="dl-side">
        <h2>{d.name}</h2>
        <p className="muted">
          de <Link href={`/jogadores/${d.playerId}`}>{d.playerName}</Link>
          {d.archetype ? ` · ${d.archetype}` : ""}
        </p>
        <dl>
          <div><dt>Força</dt><dd>{r ? Math.round(r.rating) : 1500}</dd></div>
          <div><dt>Mesas</dt><dd>{s.tables}</dd></div>
          <div><dt>Vitória</dt><dd>{pct(s.winRate)}</dd></div>
          <div><dt>VP por mesa</dt><dd>{num(s.avgVp)}</dd></div>
        </dl>
        {r && r.history.length > 0 && <RatingSpark points={r.history} width={260} />}
      </div>
    );
  };

  const shared = cards ? [...cards.a.keys()].filter((n) => cards!.b.has(n)) : [];
  const onlyA = cards ? [...cards.a.keys()].filter((n) => !cards!.b.has(n)) : [];
  const onlyB = cards ? [...cards.b.keys()].filter((n) => !cards!.a.has(n)) : [];

  return (
    <>
      <p className="muted"><Link href="/meus-decks">Meus decks</Link> › Duelo de decks</p>
      <h1>Duelo de decks</h1>
      <p className="muted">Dois decks do playgroup lado a lado: força, aproveitamento e quem terminou na frente quando os dois sentaram na mesma mesa.</p>
      <form className="row dl-pick" action="/meus-decks/duelo">
        <label>Deck 1 <Pick name="a" value={a?.id} /></label>
        <span className="dl-vs">×</span>
        <label>Deck 2 <Pick name="b" value={b?.id} /></label>
        <button type="submit">Comparar</button>
      </form>

      {a && b ? (
        <>
          <section className="dl-grid">
            <Side d={a} />
            <div className="dl-h2h">
              <span className="label">Confronto direto</span>
              {h2h.tables ? (
                <>
                  <strong>{h2h.aAhead} × {h2h.bAhead}</strong>
                  <small>
                    em {h2h.tables} {h2h.tables === 1 ? "mesa" : "mesas"} juntos{h2h.even ? ` · ${h2h.even} empate${h2h.even > 1 ? "s" : ""}` : ""}
                  </small>
                </>
              ) : (
                <small>Ainda não sentaram na mesma mesa.</small>
              )}
            </div>
            <Side d={b} />
          </section>
          {cards ? (
            <section className="card dl-cards">
              <h3>Cartas</h3>
              <div className="dl-cols">
                <div><h4>Só no {a.name}</h4><ul>{onlyA.map((n) => <li key={n}>{cards!.a.get(n)}× {n}</li>)}</ul></div>
                <div><h4>Nos dois ({shared.length})</h4><ul>{shared.map((n) => <li key={n}>{n}</li>)}</ul></div>
                <div><h4>Só no {b.name}</h4><ul>{onlyB.map((n) => <li key={n}>{cards!.b.get(n)}× {n}</li>)}</ul></div>
              </div>
            </section>
          ) : (
            <p className="faint">Um dos decks tem lista privada, então as cartas não aparecem na comparação.</p>
          )}
        </>
      ) : (
        <p className="card">Escolha os dois decks para comparar.</p>
      )}
    </>
  );
}
