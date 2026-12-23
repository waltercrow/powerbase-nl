"use server";

import { randomBytes, timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { ActionState } from "./state";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { requireOrganizer, requirePlayer } from "@/lib/auth";
import { shortDate, todayIso } from "@/lib/dates";
import { notify, notifyOrganizers } from "@/lib/notify";
import { signupsOf } from "@/lib/signups";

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
    const before = await signupsOf(gameDayId, day.signupLimit);
    await db.delete(schema.eventSignups).where(where);
    await logAction(me.id, "convocacao.sair", `cancelou a inscrição no torneio ${day.tournamentName}`, gameDayId);
    // Abriu vaga: o primeiro da lista de espera entra e recebe o aviso.
    if (before.confirmed.some((s) => s.playerId === me.id) && before.waiting.length) {
      await notify([before.waiting[0].playerId], `Abriu uma vaga no ${day.tournamentName} de ${shortDate(day.date)}: você saiu da lista de espera e está inscrito.`, `/torneios/${gameDayId}`);
    }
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
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  const before = day ? await signupsOf(gameDayId, day.signupLimit) : null;
  await db.update(schema.gameDays).set({ signupLimit: limit }).where(eq(schema.gameDays.id, gameDayId));
  if (day && before) {
    // Mais vagas: quem estava na espera e agora entrou recebe o aviso.
    const after = await signupsOf(gameDayId, limit);
    const promoted = after.confirmed.filter((s) => before.waiting.some((w) => w.playerId === s.playerId)).map((s) => s.playerId);
    await notify(promoted, `Abriu vaga no ${day.tournamentName} de ${shortDate(day.date)}: você saiu da lista de espera e está inscrito.`, `/torneios/${gameDayId}`);
  }
  await logAction(me.id, "convocacao.vagas", limit ? `definiu ${limit} vagas no torneio` : "tirou o limite de vagas do torneio", gameDayId);
  revalidatePath(`/torneios/${gameDayId}`);
  redirect(`/torneios/${gameDayId}`);
}

/** O organizador gera (ou troca) o QR code do check-in do torneio. */
export async function openCheckin(formData: FormData) {
  const me = await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId"));
  const db = await getDb();
  await db.update(schema.gameDays).set({ checkinToken: randomBytes(18).toString("base64url") }).where(eq(schema.gameDays.id, gameDayId));
  await logAction(me.id, "checkin.qr", "gerou o QR code do check-in", gameDayId);
  revalidatePath(`/organizador/dias/${gameDayId}`);
}

const sameToken = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Check-in pelo QR code da loja: marca presença no dia do torneio. Quem não se inscreveu entra se houver vaga. */
export async function checkIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requirePlayer();
  const gameDayId = Number(formData.get("gameDayId"));
  const token = String(formData.get("k") ?? "");
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day || day.kind !== "torneio" || !day.checkinToken || !sameToken(token, day.checkinToken)) return { error: "Este QR code não vale mais. Peça o novo ao organizador." };
  if (day.date !== todayIso()) return { error: "O check-in abre só no dia do torneio." };
  const where = and(eq(schema.eventSignups.gameDayId, gameDayId), eq(schema.eventSignups.playerId, me.id));
  const [mine] = await db.select().from(schema.eventSignups).where(where);
  if (mine?.checkedInAt) return { message: "Sua presença já estava confirmada." };
  if (!mine) {
    const { confirmed } = await signupsOf(gameDayId, day.signupLimit);
    if (day.signupLimit != null && confirmed.length >= day.signupLimit) return { error: "O torneio está lotado. Fale com o organizador." };
    await db.insert(schema.eventSignups).values({ gameDayId, playerId: me.id, checkedInAt: new Date() });
  } else {
    await db.update(schema.eventSignups).set({ checkedInAt: new Date() }).where(where);
  }
  await logAction(me.id, "checkin.presente", `fez check-in no torneio ${day.tournamentName}`, gameDayId);
  revalidatePath(`/torneios/${gameDayId}`);
  revalidatePath(`/organizador/dias/${gameDayId}`);
  return { message: "Presença confirmada. Bom jogo!" };
}
