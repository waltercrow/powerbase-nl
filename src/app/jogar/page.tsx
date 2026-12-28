import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { requirePlayer } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { loadJogar, type TableCard } from "@/lib/jogar";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { latestDecks } from "@/components/DeckDeclare";
import { photoVersions } from "@/lib/queries";
import { OpenTable } from "./OpenTable";

export const metadata = { title: "Jogar · Powerbase NL" };
export const dynamic = "force-dynamic";

const STATE: Record<TableCard["state"], string> = { montando: "Montando", jogando: "Em jogo", encerrada: "Encerrada", validada: "Validada" };

function Card({ t, me, showDate }: { t: TableCard; me: number; showDate?: boolean }) {
  const mine = t.players.some((p) => p.playerId === me);
  return (
    <Link href={`/mesa/${t.gameDayId}/${t.round}/${t.tableNumber}`} className={`jg-card${mine ? " mine" : ""}`}>
      <div className="jg-felt">
        <span className="jg-title">Mesa {t.tableNumber}</span>
        <span className="jg-sub">{showDate ? `${shortDate(t.date)} · ` : ""}{t.round}ª partida</span>
      </div>
      <div className="jg-faces">
        {t.players.length === 0 ? (
          <span className="faint">Ninguém sentado ainda</span>
        ) : (
          t.players.map((p) => (
            <span key={p.playerId} className={`jg-face${p.out ? " out" : ""}${p.playerId === me ? " me" : ""}`} title={p.name}>
              <Avatar playerId={p.playerId} name={p.name} version={p.photo} size={34} />
            </span>
          ))
        )}
      </div>
      <em className={`pc-state ${t.state === "validada" ? "validada" : t.state}`}>
        {t.short ? "Não conta" : t.state === "encerrada" && t.submitted ? "Aguarda validação" : STATE[t.state]}
      </em>
    </Link>
  );
}

/** Jogar: abrir uma mesa, ver as mesas de hoje e (para o organizador) as que aguardam validação. */
export default async function JogarPage({ searchParams }: { searchParams: Promise<{ com?: string }> }) {
  const me = await requirePlayer();
  const { com } = await searchParams;
  const { todays, open, pending, todayDays } = await loadJogar(me.isOrganizer);
  const live = todays.filter((t) => t.state === "montando" || t.state === "jogando");
  const db = await getDb();
  const [roster, photos, myDecks] = await Promise.all([
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players).where(eq(schema.players.active, true)).orderBy(schema.players.name),
    photoVersions(),
    latestDecks(me.id),
  ]);
  // Só quem está jogando de verdade fica preso: quem está numa mesa que não começou passa para a nova.
  const busy = new Map(
    live
      .filter((t) => t.state === "jogando")
      .flatMap((t) => t.players.filter((p) => !p.out).map((p) => [p.playerId, `em jogo na ${t.round}ª partida, mesa ${t.tableNumber}`] as const)),
  );
  const latest = [...todays].reverse().find((t) => t.players.length > 1);
  const pendingDays = [...new Map(pending.map((t) => [t.gameDayId, t.date])).entries()];
  const done = todays.filter((t) => t.state === "encerrada" || t.state === "validada");
  return (
    <div className="jg">
      <header className="jg-head">
        <div>
          <h1>Jogar</h1>
          <p className="muted">
            Marque quem joga, comece o relógio e, no fim, encerre a mesa com o VP de cada um. Todas as mesas da noite somam no mesmo dia de jogo.
          </p>
        </div>
        <OpenTable
          me={me.id}
          players={roster.map((p) => ({ id: p.id, name: p.name, photo: photos.get(p.id) ?? null, busy: busy.get(p.id) ?? null }))}
          last={latest?.players.map((p) => p.playerId) ?? []}
          start={com ? com.split(",").map(Number) : null}
        />
      </header>
      {myDecks.length === 0 ? (
        <Link href="/meus-decks#subir" className="notice">
          <strong>Suba o seu deck.</strong> Cole o link do VDB ou do Amaranth, e na mesa é só tocar nele.
          <span className="arrow">→</span>
        </Link>
      ) : (
        <p className="faint jg-day">
          Você tem {myDecks.length} {myDecks.length === 1 ? "deck" : "decks"} no site. <Link href="/meus-decks#subir">Subir outro deck →</Link>
        </p>
      )}
      {todayDays[0] ? (
        <p className="faint jg-day">
          Hoje: {todayDays.map((d) => d.kind === "torneio" ? d.tournamentName : d.location || "dia de jogo").join(", ")}.{" "}
          {todayDays[0] && <Link href={`/mesa/${todayDays[0].id}`}>Parcial do dia →</Link>}{" "}
          {todayDays[0] && <Link href={`/telao?dia=${todayDays[0].id}`}>Telão do Elysium (para a TV) →</Link>}
        </p>
      ) : (
        <p className="faint jg-day">Ainda não há dia de jogo hoje. Ao abrir a primeira mesa, o dia é criado e o organizador recebe o aviso.</p>
      )}

      {pending.length > 0 && (
        <section className="jg-sec">
          <h2>Mesas fora do leaderboard</h2>
          {pendingDays.map(([id, date]) => (
            <Link key={id} href={`/organizador/dias/${id}#validar`} className="notice">
              <strong>Os pontos de {shortDate(date)} ainda não contam.</strong> Confira as mesas do dia e publique todas de uma vez.
              <span className="arrow">→</span>
            </Link>
          ))}
          <div className="jg-grid">{pending.map((t) => <Card key={`${t.gameDayId}-${t.round}-${t.tableNumber}`} t={t} me={me.id} showDate />)}</div>
        </section>
      )}

      <section className="jg-sec">
        <h2>Mesas de hoje</h2>
        {live.length === 0 && done.length === 0 ? (
          <p className="faint">Nenhuma mesa aberta hoje.</p>
        ) : (
          <div className="jg-grid">
            {[...live, ...done].map((t) => <Card key={`${t.gameDayId}-${t.round}-${t.tableNumber}`} t={t} me={me.id} />)}
          </div>
        )}
      </section>

      {open.length > 0 && (
        <section className="jg-sec">
          <h2>Ficaram em andamento</h2>
          <div className="jg-grid">{open.map((t) => <Card key={`${t.gameDayId}-${t.round}-${t.tableNumber}`} t={t} me={me.id} showDate />)}</div>
        </section>
      )}
    </div>
  );
}
