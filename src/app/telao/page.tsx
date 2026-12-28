import Link from "next/link";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DayPartial } from "@/components/DayPartial";
import { requirePlayer } from "@/lib/auth";
import { WEEKDAYS, nightIso, shortDate, weekday } from "@/lib/dates";
import { loadDayPartial } from "@/lib/dayPartial";
import { photoVersions } from "@/lib/queries";
import { TableClock } from "../mesa/[dia]/[partida]/[mesa]/TableClock";
import { Refresher } from "../mesa/[dia]/[partida]/Refresher";
import { FullscreenButton } from "@/components/FullscreenButton";
import { gridShape } from "@/lib/tableLayout";

export const metadata = { title: "Telão do Elysium · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Telão do Elysium: para a TV do local. Todas as mesas em jogo agora, com os relógios, e a parcial do dia. */
export default async function TelaoPage({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const player = await requirePlayer();
  const db = await getDb();
  const wanted = Number((await searchParams).dia);
  const today = nightIso();
  const days = wanted
    ? await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, wanted))
    : await db.select().from(schema.gameDays).where(eq(schema.gameDays.date, today));
  const day = days[0];
  if (!day) {
    return (
      <div className="tv tv-empty">
        <h1>Telão do Elysium</h1>
        <p className="muted">Não tem dia de jogo hoje. O telão mostra as mesas em jogo e a parcial assim que a primeira mesa abrir.</p>
        <Link href="/jogar">Ir para Jogar</Link>
      </div>
    );
  }
  const [seats, clocks, partial] = await Promise.all([
    db
      .select({ round: schema.tableSeats.round, seat: schema.tableSeats.seat, tableNumber: schema.tableSeats.tableNumber, playerId: schema.tableSeats.playerId, roll: schema.tableSeats.roll, vp: schema.tableSeats.vp, outAt: schema.tableSeats.outAt, oustedBy: schema.tableSeats.oustedBy, withdrew: schema.tableSeats.withdrew, name: schema.players.name, clan: schema.players.favoriteClan })
      .from(schema.tableSeats)
      .innerJoin(schema.players, eq(schema.players.id, schema.tableSeats.playerId))
      .where(eq(schema.tableSeats.gameDayId, day.id)),
    db.select().from(schema.tableClocks).where(and(eq(schema.tableClocks.gameDayId, day.id), isNull(schema.tableClocks.validatedAt))),
    loadDayPartial(day.id),
  ]);
  // Em jogo: mesas ainda não validadas. As encerradas ficam até o organizador validar.
  const open = clocks
    .map((c) => ({ c, ts: seats.filter((s) => s.round === c.round && s.tableNumber === c.tableNumber).sort((a, b) => a.seat - b.seat) }))
    .filter((x) => x.ts.length > 0)
    .sort((a, b) => Number(Boolean(a.c.endedAt)) - Number(Boolean(b.c.endedAt)) || a.c.round - b.c.round || a.c.tableNumber - b.c.tableNumber);
  const photos = await photoVersions([...new Set(seats.map((s) => s.playerId))]);
  const playing = open.filter((x) => x.c.startedAt && !x.c.endedAt).length;
  const now = Date.now();

  return (
    <div className="tv mz mz-all" style={gridShape(open.length)}>
      <Refresher />
      <div className="tv-head">
        <div>
          <h1>Telão do Elysium</h1>
          <p className="muted">
            {WEEKDAYS[weekday(day.date)].replace(/^./, (c) => c.toUpperCase())}, {shortDate(day.date)}
            {day.location ? ` · ${day.location}` : ""} · {playing} {playing === 1 ? "mesa" : "mesas"} em jogo
          </p>
        </div>
        <FullscreenButton />
      </div>
      {open.length > 0 ? (
        <div className="mz-grid">
          {open.map(({ c, ts }) => (
            <div key={`${c.round}-${c.tableNumber}`} className="tv-table">
              <TableClock
                compact
                showRound
                ids={{ gameDayId: day.id, round: c.round, tableNumber: c.tableNumber }}
                me={0}
                canControl={false}
                isOrganizer={false}
                serverNow={now}
                clock={{ durationMin: c.durationMin, startedAt: c.startedAt?.getTime() ?? null, pausedAt: c.pausedAt?.getTime() ?? null, pausedMs: c.pausedMs }}
                championId={c.championId}
                endedAt={c.endedAt?.getTime() ?? null}
                winMethod={c.winMethod}
                seats={ts.map((s) => ({ seat: s.seat, playerId: s.playerId, name: s.name, roll: s.roll, vp: s.vp, outAt: s.outAt?.getTime() ?? null, oustedBy: s.oustedBy, withdrew: s.withdrew, photo: photos.get(s.playerId), clan: s.clan }))}
              />
            </div>
          ))}
        </div>
      ) : (
        <p className="faint tv-wait">Nenhuma mesa aberta agora.</p>
      )}
      {partial && partial.standings.length > 0 && (
        <section className="tv-partial">
          <h2>Parcial do dia</h2>
          <DayPartial data={partial} links={false} />
        </section>
      )}
    </div>
  );
}
