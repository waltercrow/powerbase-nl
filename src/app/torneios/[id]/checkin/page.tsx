import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { checkIn } from "@/app/actions/signups";
import { ActionForm } from "@/components/ActionForm";
import { getDb, schema } from "@/db";
import { currentPlayer } from "@/lib/session";
import { longDate } from "@/lib/dates";

export const metadata = { title: "Check-in · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Página aberta pelo QR code da loja: o jogador confirma que chegou. */
export default async function CheckinPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const { id } = await params;
  const { k = "" } = await searchParams;
  const me = await currentPlayer();
  if (!me) redirect(`/entrar?volta=${encodeURIComponent(`/torneios/${Number(id)}/checkin?k=${k.replace(/[^\w-]/g, "").slice(0, 64)}`)}`);
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, Number(id)));
  if (!day || day.kind !== "torneio") notFound();
  return (
    <section className="card ck">
      <h1>Check-in</h1>
      <p>
        <b>{day.tournamentName}</b>
        <br />
        <span className="muted">{longDate(day.date)} · {day.location || "Local a definir"}</span>
      </p>
      <p className="faint">Olá, {me.name.split(" ")[0]}. Confirme que você chegou. Quem não se senta até 15 minutos depois do início conta derrota na rodada.</p>
      <ActionForm action={checkIn} submitLabel="Cheguei, confirmar presença">
        <input type="hidden" name="gameDayId" value={day.id} />
        <input type="hidden" name="k" value={k.slice(0, 64)} />
      </ActionForm>
    </section>
  );
}
