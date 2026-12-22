"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { requireOrganizer, requirePlayer } from "@/lib/auth";
import { shortDate, todayIso } from "@/lib/dates";
import { notifyOrganizers } from "@/lib/notify";

/** Convocação: o jogador se inscreve no torneio ou cancela a inscrição. */
export async function toggleSignup(formData: FormData) {
  const me = await requirePlayer();
  const gameDayId = Number(formData.get("gameDayId"));
  const back = String(formData.get("back") ?? "") || `/torneios/${gameDayId}`;
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day || day.kind !== "torneio" || day.date < todayIso()) redirect(back);
  const where = and(eq(schema.eventSignups.gameDayId, gameDayId), eq(schema.eventSignups.playerId, me.id));
  const [mine] = await db.select().from(schema.eventSignups).where(where);
  if (mine) {
    await db.delete(schema.eventSignups).where(where);
    await logAction(me.id, "convocacao.sair", `cancelou a inscrição no torneio ${day.tournamentName}`, gameDayId);
  } else {
    await db.insert(schema.eventSignups).values({ gameDayId, playerId: me.id });
    await logAction(me.id, "convocacao.entrar", `se inscreveu no torneio ${day.tournamentName}`, gameDayId);
    await notifyOrganizers(`${me.name.split(" ")[0]} se inscreveu no ${day.tournamentName} de ${shortDate(day.date)}.`, `/torneios/${gameDayId}`);
  }
  revalidatePath(`/torneios/${gameDayId}`);
  revalidatePath("/calendario");
  redirect(back);
}

/** O organizador define quantas vagas o torneio tem. */
export async function setSignupLimit(formData: FormData) {
  const me = await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const n = Number(formData.get("limit"));
  const limit = Number.isInteger(n) && n > 0 ? Math.min(n, 300) : null;
  const db = await getDb();
  await db.update(schema.gameDays).set({ signupLimit: limit }).where(eq(schema.gameDays.id, gameDayId));
  await logAction(me.id, "convocacao.vagas", limit ? `definiu ${limit} vagas no torneio` : "tirou o limite de vagas do torneio", gameDayId);
  revalidatePath(`/torneios/${gameDayId}`);
  redirect(`/torneios/${gameDayId}`);
}
