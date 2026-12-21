"use server";

import { notify } from "@/lib/notify";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { awardCatalog } from "@/lib/awardCatalog";
import { logAction } from "@/lib/audit";
import { requireOrganizer } from "@/lib/auth";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Organizador entrega uma conquista ou registra um destaque.
 * Pela tela do dia de jogo vem gameDayId; pela aba Conquistas vem a data escolhida.
 */
export async function grantAward(formData: FormData) {
  const me = await requireOrganizer();
  const gameDayId = Number(formData.get("gameDayId")) || null;
  const date = String(formData.get("date") ?? "");
  const playerId = Number(formData.get("playerId"));
  const award = String(formData.get("award") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 300);
  const def = (await awardCatalog()).get(award);
  const base = gameDayId ? `/organizador/dias/${gameDayId}` : "/organizador/conquistas";
  const anchor = gameDayId ? `#${def?.kind === "conquista" ? "conquistas" : "destaques"}` : "#entregar";
  const back = (erro = ""): never => redirect(`${base}${erro ? `?erro=${erro}` : ""}${anchor}`);
  if (!playerId || !def || !def.active) back("campos");
  if (!gameDayId && !DATE.test(date)) back("data");
  if (award === "outro" && !note) back("detalhe");
  const db = await getDb();
  if (def!.kind === "conquista") {
    const [has] = await db
      .select({ id: schema.playerAwards.id })
      .from(schema.playerAwards)
      .where(and(eq(schema.playerAwards.playerId, playerId), eq(schema.playerAwards.award, award)));
    if (has) back("repetida");
  }
  await db.insert(schema.playerAwards).values({ playerId, award, gameDayId, date: gameDayId ? null : date, note });
  const [who] = await db.select({ name: schema.players.name }).from(schema.players).where(eq(schema.players.id, playerId));
  await logAction(me.id, "conquista.entregar", `entregou ${def!.name} para ${who?.name ?? playerId}`, gameDayId);
  await notify(
    [playerId],
    def!.kind === "conquista" ? `Você recebeu a conquista ${def!.name}.` : `Você ganhou um destaque do dia: ${def!.name}.`,
    `/jogadores/${playerId}`,
  );
  revalidatePath(`/jogadores/${playerId}`);
  back();
}

/** Organizador desfaz uma entrega feita por engano. */
export async function revokeAward(formData: FormData) {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [row] = await db.delete(schema.playerAwards).where(eq(schema.playerAwards.id, id)).returning();
  if (row) revalidatePath(`/jogadores/${row.playerId}`);
  if (row) await logAction(me.id, "conquista.desfazer", `desfez a entrega de ${row.award} (jogador ${row.playerId})`, row.gameDayId);
  const gameDayId = Number(formData.get("gameDayId"));
  redirect(gameDayId ? `/organizador/dias/${gameDayId}` : "/organizador/conquistas#historico");
}

/** Organizador cria uma conquista nova. */
export async function createAchievement(formData: FormData) {
  await requireOrganizer();
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  const description = String(formData.get("description") ?? "").trim().slice(0, 200);
  if (!name) redirect("/organizador/conquistas?erro=nome#criar");
  const db = await getDb();
  await db.insert(schema.achievementDefs).values({ name, description });
  redirect("/organizador/conquistas?ok=criada#criar");
}

/** Organizador muda o nome ou a descrição de uma conquista criada por ele. */
export async function updateAchievement(formData: FormData) {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  const description = String(formData.get("description") ?? "").trim().slice(0, 200);
  if (!name) redirect("/organizador/conquistas?erro=nome#criar");
  const db = await getDb();
  await db.update(schema.achievementDefs).set({ name, description }).where(eq(schema.achievementDefs.id, id));
  revalidatePath("/", "layout");
  redirect("/organizador/conquistas#criar");
}

/** Arquiva (some da lista de entrega, mas quem já ganhou continua com ela) ou reativa. */
export async function toggleAchievement(formData: FormData) {
  await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [row] = await db.select().from(schema.achievementDefs).where(eq(schema.achievementDefs.id, id));
  if (row) await db.update(schema.achievementDefs).set({ active: !row.active }).where(eq(schema.achievementDefs.id, id));
  redirect("/organizador/conquistas#criar");
}
