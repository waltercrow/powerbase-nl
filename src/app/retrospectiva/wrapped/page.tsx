import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { awardCatalog } from "@/lib/awardCatalog";
import { MONTHS, longDate, todayIso } from "@/lib/dates";
import { achievements, attendance, personalRecords } from "@/lib/profile";
import { allAwardRows, datedResultRows, pastGameDayDates } from "@/lib/queries";
import { computeStandings } from "@/lib/ranking";
import { isRetroOpen } from "@/lib/retro";
import { Stories, type Slide } from "./Stories";

const vp1 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default async function WrappedPage({ searchParams }: { searchParams: Promise<{ ano?: string; jogador?: string }> }) {
  const me = await requirePlayer();
  const sp = await searchParams;
  const today = todayIso();
  const year = /^\d{4}$/.test(sp.ano ?? "") ? sp.ano! : today.slice(0, 4);
  if (!isRetroOpen(year, today) && !me.isOrganizer) notFound();
  // O organizador pode ver o de qualquer jogador; os demais veem só o próprio.
  const playerId = me.isOrganizer && sp.jogador ? Number(sp.jogador) : me.id;
  const db = await getDb();
  const [player] = await db.select().from(schema.players).where(eq(schema.players.id, playerId));
  if (!player) notFound();

  const [allRows, days, awards] = await Promise.all([datedResultRows(), pastGameDayDates(today), allAwardRows()]);
  const rows = allRows.filter((r) => r.date.startsWith(year));
  const awardByKey = await awardCatalog();
  const mine = rows.filter((r) => r.playerId === playerId);
  const standings = computeStandings(rows);
  const st = standings.find((s) => s.playerId === playerId);
  const back = `/retrospectiva?ano=${year}`;
  const first = player.name.split(" ")[0];

  if (!st) {
    return <Stories back={back} slides={[{ tone: 0, kicker: `Temporada ${year}`, big: `${first}, a Jyhad sentiu sua falta.`, text: "Você não jogou nenhum dia nesta temporada. Que tal começar no próximo dia de jogo?" }]} />;
  }

  const yearDays = days.filter((d) => d.startsWith(year));
  const pres = attendance(yearDays, new Set(mine.map((r) => r.date)));
  const moreTablesThan = standings.filter((s) => s.tables < st.tables).length;
  const pctTables = standings.length > 1 ? Math.round((moreTablesThan / (standings.length - 1)) * 100) : 100;
  const rec = personalRecords(mine);

  const gwByMonth = new Map<number, number>();
  for (const r of mine) gwByMonth.set(Number(r.date.slice(5, 7)), (gwByMonth.get(Number(r.date.slice(5, 7))) ?? 0) + r.gw);
  const bestMonth = [...gwByMonth.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const decks = new Set(mine.map((r) => r.deckName).filter(Boolean));
  const deckTables = new Map<string, { tables: number; gw: number }>();
  for (const r of mine) if (r.deckName) {
    const d = deckTables.get(r.deckName) ?? { tables: 0, gw: 0 };
    deckTables.set(r.deckName, { tables: d.tables + r.tables, gw: d.gw + r.gw });
  }
  const favDeck = [...deckTables.entries()].sort((a, b) => b[1].tables - a[1].tables)[0];

  const myAwards = awards.filter((a) => a.playerId === playerId && (a.date ?? "").startsWith(year));
  const highlights = myAwards.filter((a) => awardByKey.get(a.award)?.kind === "destaque");
  const conquests = [
    ...myAwards.filter((a) => awardByKey.get(a.award)?.kind === "conquista").map((a) => awardByKey.get(a.award)!.name),
    ...achievements(allRows, playerId).filter((b) => b.earnedOn?.startsWith(year)).map((b) => b.name),
  ];

  const slides: Slide[] = [
    { tone: 0, kicker: `Temporada ${year}`, big: `${first}, este foi o seu ano na Jyhad.`, text: "Toque para avançar." },
    {
      tone: 1,
      kicker: "Presença",
      big: `${pres.played} de ${pres.total} dias de jogo`,
      text: `${st.tables} mesas jogadas: ${pctTables === 100 ? "ninguém jogou mais que você" : `mais que ${pctTables}% do playgroup`}.${pres.longest > 1 ? ` Sua maior sequência foi de ${pres.longest} dias seguidos.` : ""}`,
    },
    {
      tone: 2,
      kicker: "Sangue derramado",
      big: `${st.gw} GW · ${vp1(st.vp)} VP`,
      text: st.gw ? `Uma vitória a cada ${(st.tables / st.gw).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mesas, com média de ${(st.vp / st.tables).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} VP por mesa.` : `Média de ${(st.vp / st.tables).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} VP por mesa. O GW vem na próxima temporada.`,
    },
  ];
  if (bestMonth && bestMonth[1] > 0) slides.push({ tone: 3, kicker: "Seu mês", big: MONTHS[bestMonth[0] - 1].replace(/^./, (c) => c.toUpperCase()), text: `Foi quando você mais venceu: ${bestMonth[1]} GW em um só mês.` });
  if (rec.bestDay) slides.push({ tone: 4, kicker: "Sua noite", big: `${rec.bestDay.gw} GW em ${longDate(rec.bestDay.date).replace(/ de \d{4}$/, "")}`, text: `${vp1(rec.bestDay.vp)} VP numa só noite${rec.bestDay.deckName ? `, com ${rec.bestDay.deckName}` : ""}.` });
  if (favDeck) slides.push({ tone: 5, kicker: "Seu deck", big: favDeck[0], text: `${favDeck[1].tables} mesas e ${favDeck[1].gw} GW com ele.${decks.size > 1 ? ` Ao todo, você usou ${decks.size} decks.` : " Fiel a uma só cripta o ano todo."}` });
  if (highlights.length) slides.push({ tone: 6, kicker: "Seus lances", big: highlights.length === 1 ? "Um lance para lembrar" : `${highlights.length} lances para lembrar`, text: "Registrados pelo organizador.", list: highlights.slice(0, 4).map((h) => (h.award === "outro" ? h.note : `${awardByKey.get(h.award)!.name}${h.note ? `: ${h.note}` : ""}`)) });
  if (conquests.length) slides.push({ tone: 7, kicker: "Conquistas", big: conquests.length === 1 ? "1 conquista no ano" : `${conquests.length} conquistas no ano`, text: "Estão todas no seu perfil.", list: conquests.slice(0, 5) });
  slides.push({
    tone: 8,
    kicker: `Temporada ${year}`,
    big: `${st.position}º lugar`,
    text: st.position === 1 ? "Campeão da temporada. O sangue acaba, o ranking permanece." : st.position <= 3 ? "No pódio da temporada." : `Entre ${standings.length} jogadores no ranking.`,
    list: [`${st.gw} GW`, `${vp1(st.vp)} VP`, `${st.tables} mesas`, ...(favDeck ? [favDeck[0]] : [])],
  });

  return <Stories slides={slides} back={back} />;
}
