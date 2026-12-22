import { WEEKDAYS, capitalize, longDate, weekday } from "@/lib/dates";
import { loadDayPartial } from "@/lib/dayPartial";
import { huntCard } from "@/lib/huntCard";
import { currentPlayer } from "@/lib/session";

const vp = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Cartão de caçada da noite: o top 5 do dia em imagem para o WhatsApp. */
export async function GET(_req: Request, { params }: { params: Promise<{ dia: string }> }) {
  if (!(await currentPlayer())) return new Response("Entre no site para gerar o cartão.", { status: 401 });
  const data = await loadDayPartial(Number((await params).dia));
  if (!data) return new Response("Dia não encontrado.", { status: 404 });
  const top = data.standings.slice(0, 5);
  const tables = data.tables.filter((t) => t.state === "encerrada").length;
  return huntCard({
    kicker: "Cartão de caçada",
    title: "A caçada da noite",
    subtitle: `${capitalize(WEEKDAYS[weekday(data.day.date)])}, ${longDate(data.day.date)}${data.day.location ? ` · ${data.day.location}` : ""}`,
    rows: top.length
      ? top.map((s, i) => ({ left: `${i + 1}º`, mid: s.name, right: `${s.gw} GW · ${vp(s.vp)} VP`, gold: i === 0 }))
      : [{ left: "", mid: "Nenhuma mesa encerrada ainda", right: "" }],
    foot: `${tables} ${tables === 1 ? "mesa jogada" : "mesas jogadas"}${data.day.validatedAt ? "" : " · parcial, antes da validação"}`,
  });
}
