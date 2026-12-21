import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { WEEKDAYS, shortDate, weekday } from "@/lib/dates";
import { photoVersions } from "@/lib/queries";
import { TableClock } from "./TableClock";

export const metadata = { title: "Mesa · Powerbase NL" };
export const dynamic = "force-dynamic";

export default async function MesaPage({ params }: { params: Promise<{ dia: string; partida: string; mesa: string }> }) {
  const player = await requirePlayer();
  const p = await params;
  const gameDayId = Number(p.dia);
  const round = Number(p.partida);
  const tableNumber = Number(p.mesa);
  if (!gameDayId || !round || !tableNumber) notFound();
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day) notFound();
  const roundSeats = await db
    .select({ seat: schema.tableSeats.seat, tableNumber: schema.tableSeats.tableNumber, playerId: schema.tableSeats.playerId, roll: schema.tableSeats.roll, vp: schema.tableSeats.vp, outAt: schema.tableSeats.outAt, oustedBy: schema.tableSeats.oustedBy, name: schema.players.name })
    .from(schema.tableSeats)
    .innerJoin(schema.players, eq(schema.players.id, schema.tableSeats.playerId))
    .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round)));
  const seats = roundSeats.filter((s) => s.tableNumber === tableNumber).sort((a, b) => a.seat - b.seat);
  if (!seats.length) notFound();
  const tableNumbers = [...new Set(roundSeats.map((s) => s.tableNumber))].sort((a, b) => a - b);
  const [clock] = await db
    .select()
    .from(schema.tableClocks)
    .where(and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, round), eq(schema.tableClocks.tableNumber, tableNumber)));
  const photos = await photoVersions(seats.map((s) => s.playerId));
  const canControl = player.isOrganizer || seats.some((s) => s.playerId === player.id);
  const back = player.isOrganizer ? `/organizador/dias/${gameDayId}#mesas` : "/market-square";

  return (
    <div className="mz">
      <div className="mz-head">
        <Link href={back} className="mz-back">← Voltar</Link>
        <div>
          <h1>Mesa {tableNumber}</h1>
          <p className="muted">
            {WEEKDAYS[weekday(day.date)].replace(/^./, (c) => c.toUpperCase())}, {shortDate(day.date)} · {round}ª partida · {seats.length} jogadores · <Link href={`/mesa/${gameDayId}`}>{day.validatedAt ? "Resultado do dia" : "Parcial do dia"}</Link>
          </p>
        </div>
        {tableNumbers.length > 1 && (
          <nav className="mz-tabs" aria-label="Mesas desta partida">
            <Link href={`/mesa/${gameDayId}/${round}`}>Todas juntas</Link>
            {tableNumbers.map((n) => (
              <Link key={n} href={`/mesa/${gameDayId}/${round}/${n}`} className={n === tableNumber ? "on" : undefined}>
                Mesa {n}
              </Link>
            ))}
          </nav>
        )}
      </div>
      <TableClock
        ids={{ gameDayId, round, tableNumber }}
        me={player.id}
        canControl={canControl}
        serverNow={Date.now()}
        clock={{
          durationMin: clock?.durationMin ?? 120,
          startedAt: clock?.startedAt?.getTime() ?? null,
          pausedAt: clock?.pausedAt?.getTime() ?? null,
          pausedMs: clock?.pausedMs ?? 0,
        }}
        championId={clock?.championId ?? null}
        endedAt={clock?.endedAt?.getTime() ?? null}
        isOrganizer={player.isOrganizer}
        seats={seats.map((s) => ({ seat: s.seat, playerId: s.playerId, name: s.name, roll: s.roll, vp: s.vp, outAt: s.outAt?.getTime() ?? null, oustedBy: s.oustedBy, photo: photos.get(s.playerId) }))}
      />
    </div>
  );
}
