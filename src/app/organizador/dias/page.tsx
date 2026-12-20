import Link from "next/link";
import { count, desc, eq } from "drizzle-orm";
import { createGameDay } from "@/app/actions/gamedays";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";

export default async function DiasPage() {
  await requireOrganizer();
  const db = await getDb();
  const days = await db
    .select({ day: schema.gameDays, players: count(schema.results.id) })
    .from(schema.gameDays)
    .leftJoin(schema.results, eq(schema.results.gameDayId, schema.gameDays.id))
    .groupBy(schema.gameDays.id)
    .orderBy(desc(schema.gameDays.date));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <h1>Dias de jogo</h1>
      <div className="card">
        <h3>Novo dia de jogo</h3>
        <ActionForm action={createGameDay} submitLabel="Criar e lançar resultados">
          <div className="row">
            <label>Data <input type="date" name="date" defaultValue={today} required /></label>
            <label>Local <input name="location" /></label>
            <label>Observações <input name="notes" /></label>
          </div>
        </ActionForm>
      </div>
      <table>
        <thead><tr><th>Data</th><th>Local</th><th className="num">Jogadores lançados</th></tr></thead>
        <tbody>
          {days.map(({ day, players }) => (
            <tr key={day.id}>
              <td><Link href={`/organizador/dias/${day.id}`}>{day.date.split("-").reverse().join("/")}</Link></td>
              <td>{day.location}</td>
              <td className="num">{players}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
