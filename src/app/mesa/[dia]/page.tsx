import Link from "next/link";
import { notFound } from "next/navigation";
import { DayPartial } from "@/components/DayPartial";
import { requirePlayer } from "@/lib/auth";
import { WEEKDAYS, shortDate, weekday } from "@/lib/dates";
import { loadDayPartial } from "@/lib/dayPartial";
import { Refresher } from "./[partida]/Refresher";
import { DayGallery } from "@/components/DayGallery";
import { dayGalleryOpen } from "@/lib/settings";

export const metadata = { title: "Parcial do dia · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Parcial do dia de jogo: o que cada mesa já fez e a soma até agora, antes da validação do organizador. */
export default async function ParcialPage({ params }: { params: Promise<{ dia: string }> }) {
  const player = await requirePlayer();
  const gameDayId = Number((await params).dia);
  if (!gameDayId) notFound();
  const data = await loadDayPartial(gameDayId);
  if (!data) notFound();
  const { day } = data;
  const back = player.isOrganizer ? `/organizador/dias/${gameDayId}#validar` : "/market-square";
  return (
    <div className="mz pc-page">
      {!day.validatedAt && <Refresher />}
      <div className="mz-head">
        <Link href={back} className="mz-back">← Voltar</Link>
        <div>
          <h1>Parcial do dia</h1>
          <p className="muted">
            {WEEKDAYS[weekday(day.date)].replace(/^./, (c) => c.toUpperCase())}, {shortDate(day.date)}{day.location ? ` · ${day.location}` : ""}
          </p>
        </div>
      </div>
      {data.tables.length === 0 && data.standings.length === 0 ? (
        <p className="faint">As mesas aparecem aqui quando o organizador publicar a primeira partida.</p>
      ) : (
        <DayPartial data={data} meId={player.id} />
      )}
      {(await dayGalleryOpen(player, gameDayId)) && <DayGallery gameDayId={gameDayId} me={player} />}
      {data.standings.length > 0 && (
        <p className="pc-org">
          <a className="btn-ghost" href={`/cartao/noite/${gameDayId}`} target="_blank" rel="noreferrer">Cartão de caçada da noite (imagem para o WhatsApp)</a>
        </p>
      )}
      {player.isOrganizer && !day.validatedAt && (
        <p className="pc-org"><Link className="btn-ghost" href={`/organizador/dias/${gameDayId}#validar`}>Conferir e validar o dia</Link></p>
      )}
    </div>
  );
}
