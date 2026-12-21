"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq, isNull, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOrganizer, requirePlayer } from "@/lib/auth";
import { todayIso } from "@/lib/dates";
import { notifyAllActive } from "@/lib/notify";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const back = (date: string, extra = "") => redirect(`/calendario?mes=${date.slice(0, 7)}&dia=${date}${extra}`);

/**
 * Avisa os outros jogadores que alguém pode jogar no dia, com quantos já marcaram.
 * Um aviso por dia para cada jogador: o aviso ainda não lido daquele dia é trocado pelo novo, sem encher o sino.
 */
async function announceAvailability(playerId: number, name: string, date: string) {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.availability).where(eq(schema.availability.date, date));
  const others = await db
    .select({ id: schema.players.id })
    .from(schema.players)
    .where(and(eq(schema.players.active, true), ne(schema.players.id, playerId)));
  if (!others.length) return;
  const href = `/calendario?mes=${date.slice(0, 7)}&dia=${date}`;
  const when = new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\.$/, "");
  const first = name.split(" ")[0];
  const text = n <= 1 ? `${first} pode jogar ${when}. Marque se você também pode.` : `${first} pode jogar ${when}. Já são ${n} interessados.`;
  await db.delete(schema.notifications).where(and(eq(schema.notifications.href, href), isNull(schema.notifications.readAt)));
  await db.insert(schema.notifications).values(others.map((o) => ({ playerId: o.id, text, href })));
}

/** Marca ou desmarca o próprio jogador como disponível no dia. */
export async function toggleAvailability(formData: FormData) {
  const player = await requirePlayer();
  const date = String(formData.get("date") ?? "");
  if (!DATE.test(date) || date < todayIso()) back(date);
  const db = await getDb();
  const where = and(eq(schema.availability.playerId, player.id), eq(schema.availability.date, date));
  const [hit] = await db.select().from(schema.availability).where(where);
  if (hit) await db.delete(schema.availability).where(where);
  else {
    await db.insert(schema.availability).values({ playerId: player.id, date });
    await announceAvailability(player.id, player.name, date);
  }
  revalidatePath("/calendario");
  if (formData.get("from") === "conta") {
    revalidatePath("/minha-conta");
    redirect("/minha-conta#agenda");
  }
  back(date);
}

function readEvent(formData: FormData) {
  const time = String(formData.get("startTime") ?? "").trim();
  return {
    location: String(formData.get("location") ?? "").trim(),
    startTime: /^\d{2}:\d{2}$/.test(time) ? time : "",
    notes: String(formData.get("notes") ?? "").trim(),
  };
}

/** Organizador fecha a data: vira um dia de jogo. */
export async function closeDate(formData: FormData) {
  await requireOrganizer();
  const date = String(formData.get("date") ?? "");
  if (!DATE.test(date)) redirect("/calendario");
  const db = await getDb();
  const [existing] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.date, date));
  if (!existing) {
    const event = readEvent(formData);
    await db.insert(schema.gameDays).values({ date, ...event });
    const when = new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "long" });
    await notifyAllActive(`Dia de jogo marcado: ${when}${event.location ? ` em ${event.location}` : ""}.`, `/calendario?dia=${date}`);
  }
  revalidatePath("/", "layout");
  back(date);
}

/** Organizador altera local, horário ou a própria data de um dia fechado. */
export async function updateClosedDate(formData: FormData) {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const date = String(formData.get("date") ?? "");
  if (!DATE.test(date)) redirect("/calendario");
  const db = await getDb();
  const [clash] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.date, date));
  if (clash && clash.id !== id) back(date, "&erro=ocupado");
  await db.update(schema.gameDays).set({ date, ...readEvent(formData) }).where(eq(schema.gameDays.id, id));
  revalidatePath("/", "layout");
  back(date);
}

/** Organizador reabre a data (cancela o jogo). Só se ainda não houver resultados lançados. */
export async function cancelClosedDate(formData: FormData) {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, id));
  if (!day) redirect("/calendario");
  const [{ n }] = await db.select({ n: count() }).from(schema.results).where(eq(schema.results.gameDayId, id));
  if (n > 0) back(day.date, "&erro=resultados");
  await db.delete(schema.gameDays).where(eq(schema.gameDays.id, id));
  revalidatePath("/", "layout");
  back(day.date);
}
