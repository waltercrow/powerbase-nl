import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { WEEKDAYS, nightIso, shortDate, weekday } from "@/lib/dates";
import { photoVersions } from "@/lib/queries";
import { MyDeck } from "./MyDeck";
import { TableClock } from "./TableClock";
import { HuntDiary } from "@/components/HuntDiary";
import { DeckDeclare, latestDecks } from "@/components/DeckDeclare";
import { autoPublishOn, retroContribOpen, seatingDrawOn } from "@/lib/settings";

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
    .select({ seat: schema.tableSeats.seat, tableNumber: schema.tableSeats.tableNumber, playerId: schema.tableSeats.playerId, roll: schema.tableSeats.roll, vp: schema.tableSeats.vp, outAt: schema.tableSeats.outAt, oustedBy: schema.tableSeats.oustedBy, withdrew: schema.tableSeats.withdrew, confirmedAt: schema.tableSeats.confirmedAt, contest: schema.tableSeats.contest, name: schema.players.name, clan: schema.players.favoriteClan })
    .from(schema.tableSeats)
    .innerJoin(schema.players, eq(schema.players.id, schema.tableSeats.playerId))
    .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round)));
  const seats = roundSeats.filter((s) => s.tableNumber === tableNumber).sort((a, b) => a.seat - b.seat);
  const roundClocks = await db
    .select()
    .from(schema.tableClocks)
    .where(and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, round)));
  const clock = roundClocks.find((c) => c.tableNumber === tableNumber);
  if (!seats.length && !clock) notFound();
  const tableNumbers = [...new Set([...roundSeats.map((s) => s.tableNumber), ...roundClocks.map((c) => c.tableNumber)])].sort((a, b) => a - b);
  const everyone = await db
    .select({ id: schema.players.id, name: schema.players.name })
    .from(schema.players)
    .where(eq(schema.players.active, true))
    .orderBy(asc(schema.players.name));
  const photos = await photoVersions(everyone.map((p) => p.id));
  // Quem já está em outra mesa desta partida aparece marcado na lista de quem pode sentar.
  const busy = new Map(roundSeats.filter((s) => s.tableNumber !== tableNumber).map((s) => [s.playerId, s.tableNumber]));
  const canControl = player.isOrganizer || seats.some((s) => s.playerId === player.id) || clock?.createdBy === player.id;
  const back = "/jogar";
  const [drawOn, autoPublish] = await Promise.all([seatingDrawOn(), autoPublishOn()]);
  const orgCount = (await db.select({ id: schema.players.id }).from(schema.players).where(and(eq(schema.players.isOrganizer, true), eq(schema.players.active, true)))).length;
  // Cartas na mesa: depois de validada, cada um vê com que deck os outros jogaram (a lista privada continua privada no perfil).
  // Torneio: as listas ficam fechadas até o fim (a final validada ou o dia validado).
  const tournamentOpen = day.kind === "torneio" && !day.validatedAt && !(
    day.finalRound != null &&
    (await db.select({ v: schema.tableClocks.validatedAt }).from(schema.tableClocks).where(and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, day.finalRound)))).every((c) => c.v != null)
  );
  const seated = seats.some((s) => s.playerId === player.id);
  const myDecks = seated ? await latestDecks(player.id) : [];
  // Vale o deck declarado nesta mesa; sem declaração, o deck informado no dia.
  const deckHere = await db
    .select({ playerId: schema.tableSeats.playerId, versionId: schema.deckVersions.id, name: schema.decks.name, archetype: schema.decks.archetype })
    .from(schema.tableSeats)
    .innerJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.tableSeats.deckVersionId))
    .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
    .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round), eq(schema.tableSeats.tableNumber, tableNumber)));
  const decks = clock?.validatedAt && seats.length && !tournamentOpen
    ? (
        await db
          .select({ playerId: schema.results.playerId, versionId: schema.deckVersions.id, name: schema.decks.name, archetype: schema.decks.archetype })
          .from(schema.results)
          .innerJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
          .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
          .where(and(eq(schema.results.gameDayId, gameDayId), inArray(schema.results.playerId, seats.map((s) => s.playerId))))
      ).map((d) => deckHere.find((h) => h.playerId === d.playerId) ?? d).map((d) => ({ playerId: d.playerId, name: d.name, archetype: d.archetype, href: `/jogadores/${d.playerId}?deck=${d.versionId}` }))
    : [];

  return (
    <div className="mz">
      <div className="mz-head">
        <Link href={back} className="mz-back">← Voltar</Link>
        <div>
          <h1>Mesa {tableNumber}</h1>
          <p className="muted">
            {WEEKDAYS[weekday(day.date)].replace(/^./, (c) => c.toUpperCase())}, {shortDate(day.date)} · {round}ª partida{seats.length ? ` · ${seats.length} ${seats.length === 1 ? "jogador" : "jogadores"}` : ""}{seats.length && seats.length !== 4 && seats.length !== 5 ? " · fora do padrão da VEKN" : ""} · <Link href={`/mesa/${gameDayId}`}>Parcial do dia</Link> · <Link href="/grimorio" target="_blank" rel="noreferrer">Consultar carta e rulings</Link>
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
      {seated && (day.kind !== "torneio" || !clock?.endedAt) && (
        <MyDeck
          ids={{ gameDayId, round, tableNumber }}
          decks={myDecks.map((d) => ({ versionId: d.versionId, name: d.name, version: d.version }))}
          current={deckHere.find((d) => d.playerId === player.id) ?? null}
          started={Boolean(clock?.startedAt)}
          isOrganizer={player.isOrganizer}
        />
      )}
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
        seatCount={clock?.seatCount ?? null}
        endedAt={clock?.endedAt?.getTime() ?? null}
        isOrganizer={player.isOrganizer}
        drawOn={drawOn}
        autoPublish={autoPublish && day.kind !== "torneio"}
        canReplay={day.kind !== "torneio" && day.date === nightIso()}
        canDelete={player.isOrganizer || clock?.createdBy === player.id}
        submittedAt={clock?.submittedAt?.getTime() ?? null}
        validatedAt={clock?.validatedAt?.getTime() ?? null}
        winMethod={clock?.winMethod ?? null}
        decks={decks.sort((a, b) => (seats.find((s) => s.playerId === a.playerId)?.seat ?? 0) - (seats.find((s) => s.playerId === b.playerId)?.seat ?? 0))}
        roster={everyone.map((p) => ({ id: p.id, name: p.name, photo: photos.get(p.id), busy: busy.get(p.id) ?? null }))}
        seats={seats.map((s) => ({ seat: s.seat, playerId: s.playerId, name: s.name, roll: s.roll, vp: s.vp, outAt: s.outAt?.getTime() ?? null, oustedBy: s.oustedBy, withdrew: s.withdrew, confirmed: s.confirmedAt != null, contest: s.contest, photo: photos.get(s.playerId), clan: s.clan }))}
        isTournament={day.kind === "torneio"}
        needsOtherOrganizer={player.isOrganizer && seats.some((s) => s.playerId === player.id) && orgCount > 1}
      />
      {(!clock?.endedAt || day.kind !== "torneio") && canControl && (
        <DeckDeclare ids={{ gameDayId, round, tableNumber }} seats={seats} me={player.id} isOrganizer={player.isOrganizer} started={Boolean(clock?.startedAt)} ended={Boolean(clock?.endedAt)} closed={tournamentOpen} />
      )}
      {clock?.endedAt && seats.some((s) => s.playerId === player.id) && (await retroContribOpen(player)) && (
        <HuntDiary gameDayId={gameDayId} round={round} tableNumber={tableNumber} playerId={player.id} />
      )}
    </div>
  );
}
