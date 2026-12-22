import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { savePrediction } from "@/app/actions/retro";
import { ActionForm } from "@/components/ActionForm";
import { requirePlayer } from "@/lib/auth";
import { todayIso } from "@/lib/dates";
import { retroContribOpen } from "@/lib/settings";

export const metadata = { title: "Cápsula do tempo · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Cápsula do tempo: cada jogador escreve a previsão da temporada; tudo abre junto na retrospectiva. */
export default async function CapsulaPage() {
  const me = await requirePlayer();
  if (!(await retroContribOpen(me))) notFound();
  const today = todayIso();
  const year = Number(today.slice(0, 4));
  const db = await getDb();
  const [mine] = await db.select().from(schema.predictions).where(and(eq(schema.predictions.year, year), eq(schema.predictions.playerId, me.id)));
  const closed = today > `${year}-12-15`;
  return (
    <div className="cm">
      <p className="muted"><Link href={`/retrospectiva?ano=${year}`}>Retrospectiva</Link> › Cápsula do tempo</p>
      <h1>Cápsula do tempo {year}</h1>
      <p className="muted">
        Quem vai ser o Matusalém do Ano? Qual deck vai dominar? Qual clã ninguém vai jogar? Escreva a sua previsão. Ninguém lê antes: a cápsula abre na retrospectiva, em 16 de dezembro.
      </p>
      <section className="card">
        {closed ? (
          <p>A cápsula de {year} já fechou.{mine ? " A sua previsão está guardada." : ""}</p>
        ) : (
          <ActionForm action={savePrediction} submitLabel={mine ? "Atualizar minha previsão" : "Guardar na cápsula"}>
            <textarea name="text" defaultValue={mine?.text ?? ""} maxLength={600} placeholder="Minha previsão para a temporada" />
          </ActionForm>
        )}
      </section>
    </div>
  );
}
