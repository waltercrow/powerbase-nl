import Link from "next/link";
import { count, desc, eq } from "drizzle-orm";
import { createGameDay } from "@/app/actions/gamedays";
import { VeknGuide } from "@/components/VeknGuide";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { WEEKDAYS, todayIso, weekday } from "@/lib/dates";

const br = (d: string) => d.split("-").reverse().join("/");

export default async function DiasPage() {
  await requireOrganizer();
  const db = await getDb();
  const [days, marks, seats, results, players] = await Promise.all([
    db
      .select({ day: schema.gameDays, players: count(schema.results.id) })
      .from(schema.gameDays)
      .leftJoin(schema.results, eq(schema.results.gameDayId, schema.gameDays.id))
      .groupBy(schema.gameDays.id)
      .orderBy(desc(schema.gameDays.date)),
    db.select({ date: schema.availability.date }).from(schema.availability),
    db.select({ gameDayId: schema.tableSeats.gameDayId, round: schema.tableSeats.round, tableNumber: schema.tableSeats.tableNumber }).from(schema.tableSeats),
    db.select({ gameDayId: schema.results.gameDayId, playerId: schema.results.playerId, vp: schema.results.vp, gw: schema.results.gw }).from(schema.results),
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players),
  ]);
  const today = todayIso();
  const lastPlace = days.find((d) => d.day.location.trim())?.day.location ?? "";
  const marked = (date: string) => marks.filter((m) => m.date === date).length;
  const tablesOf = (id: number) => new Set(seats.filter((s) => s.gameDayId === id).map((s) => `${s.round}-${s.tableNumber}`)).size;
  const nameOf = new Map(players.map((p) => [p.id, p.name]));
  const bestOf = (id: number) => {
    const r = results.filter((x) => x.gameDayId === id).sort((a, b) => b.vp - a.vp || b.gw - a.gw)[0];
    return r ? `${nameOf.get(r.playerId) ?? "?"} (${String(r.vp).replace(".", ",")} VP)` : "";
  };
  const upcoming = days.filter((d) => d.day.date >= today).reverse();
  const past = days.filter((d) => d.day.date < today);

  const status = (date: string, n: number) => {
    if (date === today) return n ? { cls: "ok", text: "hoje · lançando" } : { cls: "today", text: "hoje" };
    if (date > today) return { cls: "", text: "agendado" };
    return n ? { cls: "ok", text: "lançado" } : { cls: "warn", text: "falta lançar" };
  };

  return (
    <>
      <h1>Dias de jogo</h1>
      <div className="card">
        <h3>Novo dia de jogo</h3>
        <ActionForm action={createGameDay} submitLabel="Criar dia de jogo">
          <div className="row">
            <label>Data <input type="date" name="date" defaultValue={today} required /></label>
            <label>Local <input name="location" defaultValue={lastPlace} /></label>
            <label>Observações <input name="notes" /></label>
          </div>
          <div className="row">
            <label>
              Tipo
              <select name="kind" defaultValue="jogo">
                <option value="jogo">Dia de jogo</option>
                <option value="torneio">Torneio</option>
              </select>
            </label>
            <label>Nome do torneio (só para torneio) <input name="tournamentName" maxLength={120} /></label>
          </div>
          <div className="row">
            <label>Prêmio do vencedor (torneio) <textarea name="winnerPrize" maxLength={300} /></label>
            <label>Prêmio dos participantes (torneio) <textarea name="participantPrize" maxLength={300} /></label>
            <label>Rodadas preliminares (torneio) <input name="plannedRounds" type="number" min={2} max={10} defaultValue={3} /></label>
          </div>
          <label><input type="checkbox" name="multiDeck" /> Torneio multi-deck: cada jogador pode trocar de deck entre as rodadas (anuncie antes, regra 3.1.5)</label>
        </ActionForm>
        <VeknGuide />
      </div>

      <h2 className="dy-h2">Próximos</h2>
      {upcoming.length === 0 ? (
        <p className="muted">Nenhum dia marcado. Crie um acima para ele aparecer no calendário.</p>
      ) : (
        <ul className="dy-list">
          {upcoming.map(({ day, players: n }) => {
            const st = status(day.date, n);
            return (
              <li key={day.id}>
                <Link href={`/organizador/dias/${day.id}`}>
                  <span className="dy-date"><b>{br(day.date)}</b><small>{WEEKDAYS[weekday(day.date)]}</small></span>
                  <span className="dy-place">{day.kind === "torneio" && <span className="tn-badge sm">Torneio</span>}{day.kind === "torneio" ? day.tournamentName : day.location || "Local a definir"}</span>
                  <span className="dy-info">{marked(day.date) === 1 ? "1 marcou presença" : `${marked(day.date)} marcaram presença`}</span>
                  <span className={`dy-tag ${st.cls}`}>{st.text}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="dy-h2">Realizados</h2>
      <ul className="dy-list">
        {past.map(({ day, players: n }) => {
          const st = status(day.date, n);
          const t = tablesOf(day.id);
          return (
            <li key={day.id}>
              <Link href={`/organizador/dias/${day.id}`}>
                <span className="dy-date"><b>{br(day.date)}</b><small>{WEEKDAYS[weekday(day.date)]}</small></span>
                <span className="dy-place">{day.kind === "torneio" && <span className="tn-badge sm">Torneio</span>}{day.kind === "torneio" ? day.tournamentName : day.location || "Local a definir"}</span>
                <span className="dy-info">
                  {n ? `${n} jogadores${t ? ` · ${t} mesas` : ""}` : "sem resultados"}
                  {n > 0 && <small>Melhor: {bestOf(day.id)}</small>}
                </span>
                <span className={`dy-tag ${st.cls}`}>{st.text}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
