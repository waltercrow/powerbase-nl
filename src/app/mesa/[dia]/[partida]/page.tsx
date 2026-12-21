import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { WEEKDAYS, shortDate, weekday } from "@/lib/dates";
import { photoVersions } from "@/lib/queries";
import { TableClock } from "./[mesa]/TableClock";
import { Refresher } from "./Refresher";

export const metadata = { title: "Mesas · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Mesas simultâneas: todas as mesas da partida na mesma tela, cada uma com o seu relógio. */
export default async function MesasJuntasPage({ params }: { params: Promise<{ dia: string; partida: string }> }) {
  const player = await requirePlayer();
  const p = await params;
  const gameDayId = Number(p.dia);
  const round = Number(p.partida);
  if (!gameDayId || !round) notFound();
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day) notFound();
  const [seats, clocks] = await Promise.all([
    db
      .select({ seat: schema.tableSeats.seat, tableNumber: schema.tableSeats.tableNumber, playerId: schema.tableSeats.playerId, roll: schema.tableSeats.roll, vp: schema.tableSeats.vp, outAt: schema.tableSeats.outAt, oustedBy: schema.tableSeats.oustedBy, name: schema.players.name })
      .from(schema.tableSeats)
      .innerJoin(schema.players, eq(schema.players.id, schema.tableSeats.playerId))
      .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round))),
    db.select().from(schema.tableClocks).where(and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, round))),
  ]);
  if (!seats.length) notFound();
  const photos = await photoVersions([...new Set(seats.map((s) => s.playerId))]);
  const tables = [...new Set(seats.map((s) => s.tableNumber))].sort((a, b) => a - b);
  const back = player.isOrganizer ? `/organizador/dias/${gameDayId}#mesas` : "/market-square";
  const now = Date.now();

  return (
    <div className={`mz mz-all n${Math.min(tables.length, 3)}`}>
      <Refresher />
      <div className="mz-head">
        <Link href={back} className="mz-back">← Voltar</Link>
        <div>
          <h1>{round}ª partida</h1>
          <p className="muted">
            {WEEKDAYS[weekday(day.date)].replace(/^./, (c) => c.toUpperCase())}, {shortDate(day.date)} · {tables.length} mesas ao mesmo tempo · <Link href={`/mesa/${gameDayId}`}>{day.validatedAt ? "Resultado do dia" : "Parcial do dia"}</Link>
          </p>
        </div>
      </div>
      <div className="mz-grid">
        {tables.map((n) => {
          const ts = seats.filter((s) => s.tableNumber === n).sort((a, b) => a.seat - b.seat);
          const c = clocks.find((x) => x.tableNumber === n);
          return (
            <TableClock
              key={n}
              compact
              ids={{ gameDayId, round, tableNumber: n }}
              me={player.id}
              canControl={player.isOrganizer || ts.some((s) => s.playerId === player.id)}
              isOrganizer={player.isOrganizer}
              serverNow={now}
              clock={{ durationMin: c?.durationMin ?? 120, startedAt: c?.startedAt?.getTime() ?? null, pausedAt: c?.pausedAt?.getTime() ?? null, pausedMs: c?.pausedMs ?? 0 }}
              championId={c?.championId ?? null}
              endedAt={c?.endedAt?.getTime() ?? null}
              seats={ts.map((s) => ({ seat: s.seat, playerId: s.playerId, name: s.name, roll: s.roll, vp: s.vp, outAt: s.outAt?.getTime() ?? null, oustedBy: s.oustedBy, photo: photos.get(s.playerId) }))}
            />
          );
        })}
      </div>
    </div>
  );
}
