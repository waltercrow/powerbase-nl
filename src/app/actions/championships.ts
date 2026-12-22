"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { logAction } from "@/lib/audit";
import { requireOrganizer } from "@/lib/auth";
import type { ActionState } from "./state";

const KINDS = ["pontos", "torneio", "anual"];
const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

function refresh() {
  revalidatePath("/campeonatos");
  revalidatePath("/organizador/campeonatos");
  revalidatePath("/torneios/[id]", "page");
}

/** Cria ou altera um campeonato: nome, tipo, mês, descrição, espólios e o dia em que aconteceu. */
export async function saveChampionship(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireOrganizer();
  const id = Number(formData.get("id")) || null;
  const year = Number(formData.get("year"));
  const name = clean(formData.get("name"), 80);
  const kind = KINDS.includes(String(formData.get("kind"))) ? String(formData.get("kind")) : "torneio";
  const monthRaw = Number(formData.get("month"));
  const month = kind === "pontos" || !(monthRaw >= 1 && monthRaw <= 12) ? null : monthRaw;
  const dayRaw = Number(formData.get("gameDayId"));
  const values = {
    name,
    kind,
    month,
    description: clean(formData.get("description"), 400),
    winnerPrize: clean(formData.get("winnerPrize"), 300),
    participantPrize: clean(formData.get("participantPrize"), 300),
    gameDayId: kind !== "pontos" && dayRaw > 0 ? dayRaw : null,
    sortOrder: Number(formData.get("sortOrder")) || 0,
  };
  if (!name) return { error: "Dê um nome ao campeonato." };
  if (kind !== "pontos" && !month) return { error: "Escolha o mês do evento." };
  const db = await getDb();
  if (id) {
    await db.update(schema.championships).set(values).where(eq(schema.championships.id, id));
    await logAction(me.id, "campeonato.editar", `ajustou o campeonato "${name}"`);
  } else {
    if (!(year >= 2000 && year <= 2100)) return { error: "Ano inválido." };
    await db.insert(schema.championships).values({ ...values, year });
    await logAction(me.id, "campeonato.criar", `criou o campeonato "${name}" de ${year}`);
  }
  refresh();
  return { message: "Campeonato salvo." };
}

export async function deleteChampionship(formData: FormData) {
  const me = await requireOrganizer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  const [gone] = await db.delete(schema.championships).where(eq(schema.championships.id, id)).returning();
  if (gone) await logAction(me.id, "campeonato.apagar", `apagou o campeonato "${gone.name}" de ${gone.year}`);
  refresh();
  redirect(`/organizador/campeonatos?ano=${gone?.year ?? ""}`);
}

/** Copia a estrutura (nomes, meses e espólios) de um ano para o seguinte. */
export async function copySeason(formData: FormData) {
  const me = await requireOrganizer();
  const from = Number(formData.get("from"));
  const to = Number(formData.get("to"));
  const db = await getDb();
  const [list, existing] = await Promise.all([
    db.select().from(schema.championships).where(eq(schema.championships.year, from)),
    db.select().from(schema.championships).where(eq(schema.championships.year, to)),
  ]);
  if (list.length && !existing.length && to > 2000 && to < 2101) {
    await db.insert(schema.championships).values(
      list.map(({ kind, name, month, description, winnerPrize, participantPrize, sortOrder }) => ({ year: to, kind, name, month, description, winnerPrize, participantPrize, sortOrder })),
    );
    await logAction(me.id, "campeonato.copiar", `copiou os campeonatos de ${from} para ${to}`);
  }
  refresh();
  redirect(`/organizador/campeonatos?ano=${to}`);
}
