"use server";

import { applyDeclaredDecks, deckCutoff, versionBefore } from "@/lib/deckIntegrity";
import { deckLegality } from "@/lib/deckStats";
import { cryptInfo } from "@/lib/cardInfo";
import { notify, notifyOrganizers } from "@/lib/notify";
import { logAction } from "@/lib/audit";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePlayer } from "@/lib/auth";
import { deckCounts, deckHash, DeckImportError, deckWarnings, importDeck } from "@/lib/krcg";
import type { ActionState } from "./state";

/** Lê o link ou a lista e guarda como deck novo do jogador. */
async function saveNewDeck(player: { id: number; newDecksPrivate: boolean }, formData: FormData) {
  let imported;
  try {
    imported = await importDeck(String(formData.get("input") ?? ""));
  } catch (e) {
    if (e instanceof DeckImportError) return { error: e.message };
    throw e;
  }
  const name = String(formData.get("name") ?? "").trim() || imported.name || "Deck sem nome";
  const { crypt, library } = deckCounts(imported.cards);
  const db = await getDb();
  const [deck] = await db
    .insert(schema.decks)
    .values({ playerId: player.id, name, source: imported.source, sourceUrl: imported.sourceUrl, isPrivate: player.newDecksPrivate })
    .returning();
  const [version] = await db
    .insert(schema.deckVersions)
    .values({ deckId: deck.id, version: 1, cards: imported.cards, hash: deckHash(imported.cards), cryptCount: crypt, libraryCount: library })
    .returning({ id: schema.deckVersions.id });
  revalidatePath("/meus-decks");
  return { versionId: version.id, name, message: `"${name}" importado: cripta ${crypt}, biblioteca ${library}.`, warnings: deckWarnings(imported.cards) };
}

export async function importNewDeck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const saved = await saveNewDeck(player, formData);
  return "error" in saved ? { error: saved.error } : { message: saved.message, warnings: saved.warnings };
}

/** Sobe um deck na tela da mesa e já escolhe ele. Se a partida já tinha começado, o organizador é avisado para escolher. */
export async function uploadTableDeck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const [gameDayId, round, tableNumber] = ["gameDayId", "round", "tableNumber"].map((k) => Number(formData.get(k)));
  const db = await getDb();
  const [seat] = await db
    .select({ id: schema.tableSeats.id })
    .from(schema.tableSeats)
    .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round), eq(schema.tableSeats.tableNumber, tableNumber), eq(schema.tableSeats.playerId, player.id)));
  if (!seat) return { error: "Você não está nesta mesa." };
  const saved = await saveNewDeck(player, formData);
  if ("error" in saved) return { error: saved.error };
  const pick = new FormData();
  for (const [k, v] of Object.entries({ gameDayId, round, tableNumber, deckVersionId: saved.versionId })) pick.set(k, String(v));
  const declared = await declareDeck({}, pick);
  if (!declared.error) return { message: `Deck "${saved.name}" salvo e escolhido para esta mesa.`, warnings: saved.warnings };
  const [clock] = await db
    .select({ startedAt: schema.tableClocks.startedAt })
    .from(schema.tableClocks)
    .where(and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, round), eq(schema.tableClocks.tableNumber, tableNumber)));
  if (!clock?.startedAt) return { error: `O deck "${saved.name}" foi salvo em Meus decks, mas não entrou nesta mesa. ${declared.error}` };
  await notifyOrganizers(`${player.name.split(" ")[0]} subiu o deck "${saved.name}" depois de a partida começar. Confira e escolha ele na mesa.`, `/mesa/${gameDayId}/${round}/${tableNumber}`);
  return { message: `Deck "${saved.name}" salvo em Meus decks. Como a partida já tinha começado, o organizador foi avisado para confirmar que foi este.` };
}

/** Reimporta o link salvo. Cria uma nova versão só se a lista mudou. */
export async function refreshDeck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const deckId = Number(formData.get("deckId"));
  const db = await getDb();
  const [deck] = await db
    .select()
    .from(schema.decks)
    .where(and(eq(schema.decks.id, deckId), eq(schema.decks.playerId, player.id)));
  if (!deck) return { error: "Deck não encontrado." };
  if (!deck.sourceUrl) return { error: "Esse deck veio de texto. Importe a lista nova como outro deck." };

  let imported;
  try {
    imported = await importDeck(deck.sourceUrl);
  } catch (e) {
    if (e instanceof DeckImportError) return { error: e.message };
    throw e;
  }
  const [latest] = await db
    .select()
    .from(schema.deckVersions)
    .where(eq(schema.deckVersions.deckId, deck.id))
    .orderBy(desc(schema.deckVersions.version))
    .limit(1);
  const hash = deckHash(imported.cards);
  if (latest && latest.hash === hash) return { message: "Nada mudou desde a última importação." };

  const { crypt, library } = deckCounts(imported.cards);
  const version = (latest?.version ?? 0) + 1;
  await db.insert(schema.deckVersions).values({
    deckId: deck.id,
    version,
    cards: imported.cards,
    hash,
    cryptCount: crypt,
    libraryCount: library,
  });
  revalidatePath("/meus-decks");
  return { message: `Versão ${version} salva.`, warnings: deckWarnings(imported.cards) };
}

/** Associa uma versão de deck a um resultado do próprio jogador (ou qualquer um, se organizador). */
export async function setResultDeck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const resultId = Number(formData.get("resultId"));
  const raw = String(formData.get("deckVersionId") ?? "");
  const deckVersionId = raw ? Number(raw) : null;
  const db = await getDb();

  const [result] = await db.select().from(schema.results).where(eq(schema.results.id, resultId));
  if (!result || (result.playerId !== player.id && !player.isOrganizer)) return { error: "Resultado não encontrado." };
  // Depois de escolhido, o deck fica travado: só muda com pedido aprovado pelo organizador.
  if (result.deckVersionId !== null && !player.isOrganizer) return { error: "O deck deste dia já está travado. Peça a troca ao organizador." };

  if (deckVersionId !== null) {
    const [owned] = await db
      .select({ id: schema.deckVersions.id })
      .from(schema.deckVersions)
      .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
      .where(and(eq(schema.deckVersions.id, deckVersionId), eq(schema.decks.playerId, result.playerId)));
    if (!owned) return { error: "Esse deck não é do jogador." };
    // Integridade: versão criada depois de a mesa começar só vale com aprovação do organizador.
    if (!player.isOrganizer && !(await versionBefore(deckVersionId, await deckCutoff(result.gameDayId, result.playerId)))) {
      const pending = and(eq(schema.deckChangeRequests.resultId, resultId), eq(schema.deckChangeRequests.status, "pendente"));
      const [open] = await db.select().from(schema.deckChangeRequests).where(pending);
      const reason = LATE_REASON;
      if (open) await db.update(schema.deckChangeRequests).set({ toVersionId: deckVersionId, reason, createdAt: new Date() }).where(eq(schema.deckChangeRequests.id, open.id));
      else {
        await db.insert(schema.deckChangeRequests).values({ resultId, playerId: player.id, fromVersionId: null, toVersionId: deckVersionId, reason });
        await notifyOrganizers(`${player.name} informou um deck editado depois da mesa. Confira antes de aprovar.`, "/organizador/pedidos");
      }
      revalidatePath("/meus-jogos");
      revalidatePath("/organizador/pedidos");
      return { message: "Essa versão do deck é de depois da mesa começar, então foi para o organizador aprovar." };
    }
  }
  await db.update(schema.results).set({ deckVersionId }).where(eq(schema.results.id, resultId));
  revalidatePath("/meus-jogos");
  revalidatePath("/leaderboard");
  return { message: "Deck registrado." };
}

/** Preenche de uma vez todos os dias do próprio jogador que estão sem deck. */
export async function fillMissingDecks(formData: FormData) {
  const player = await requirePlayer();
  const deckVersionId = Number(formData.get("deckVersionId"));
  const db = await getDb();
  const [owned] = await db
    .select({ id: schema.deckVersions.id })
    .from(schema.deckVersions)
    .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
    .where(and(eq(schema.deckVersions.id, deckVersionId), eq(schema.decks.playerId, player.id)));
  let late = 0;
  if (owned) {
    const open = await db
      .select({ id: schema.results.id, gameDayId: schema.results.gameDayId })
      .from(schema.results)
      .where(and(eq(schema.results.playerId, player.id), isNull(schema.results.deckVersionId)));
    for (const r of open) {
      // Só preenche os dias em que essa versão já existia antes da mesa; os outros ficam para escolher um a um.
      if (await versionBefore(deckVersionId, await deckCutoff(r.gameDayId, player.id))) await db.update(schema.results).set({ deckVersionId }).where(eq(schema.results.id, r.id));
      else late++;
    }
    revalidatePath("/meus-jogos");
    revalidatePath("/leaderboard");
  }
  redirect(late ? `/meus-jogos?ok=preenchidos&depois=${late}` : "/meus-jogos?ok=preenchidos");
}

async function ownedVersion(versionId: number, playerId: number) {
  const db = await getDb();
  const [owned] = await db
    .select({ id: schema.deckVersions.id })
    .from(schema.deckVersions)
    .innerJoin(schema.decks, eq(schema.decks.id, schema.deckVersions.deckId))
    .where(and(eq(schema.deckVersions.id, versionId), eq(schema.decks.playerId, playerId)));
  return Boolean(owned);
}

/** Jogador pede para trocar o deck de um dia já travado. Fica pendente até o organizador decidir. */
export async function requestDeckChange(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const resultId = Number(formData.get("resultId"));
  const toVersionId = Number(formData.get("deckVersionId"));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 200);
  const db = await getDb();
  const [result] = await db.select().from(schema.results).where(eq(schema.results.id, resultId));
  if (!result || result.playerId !== player.id) return { error: "Resultado não encontrado." };
  if (!toVersionId || !(await ownedVersion(toVersionId, player.id))) return { error: "Escolha um dos seus decks." };
  if (toVersionId === result.deckVersionId) return { error: "Esse já é o deck do dia." };
  const pending = and(eq(schema.deckChangeRequests.resultId, resultId), eq(schema.deckChangeRequests.status, "pendente"));
  const [open] = await db.select().from(schema.deckChangeRequests).where(pending);
  if (open) await db.update(schema.deckChangeRequests).set({ toVersionId, reason, createdAt: new Date() }).where(eq(schema.deckChangeRequests.id, open.id));
  else {
    await db.insert(schema.deckChangeRequests).values({ resultId, playerId: player.id, fromVersionId: result.deckVersionId, toVersionId, reason });
    await notifyOrganizers(`${player.name} pediu para trocar o deck de um dia de jogo.`, "/organizador/pedidos");
  }
  revalidatePath("/meus-jogos");
  revalidatePath("/organizador/pedidos");
  return { message: "Pedido enviado ao organizador." };
}

/** Jogador desiste de um pedido pendente. */
export async function cancelDeckChange(formData: FormData) {
  const player = await requirePlayer();
  const id = Number(formData.get("id"));
  const db = await getDb();
  await db
    .delete(schema.deckChangeRequests)
    .where(and(eq(schema.deckChangeRequests.id, id), eq(schema.deckChangeRequests.playerId, player.id), eq(schema.deckChangeRequests.status, "pendente")));
  revalidatePath("/organizador/pedidos");
  redirect("/meus-jogos");
}

/** Organizador aprova (troca o deck do dia) ou recusa o pedido. */
export async function decideDeckChange(formData: FormData) {
  const player = await requirePlayer();
  if (!player.isOrganizer) redirect("/leaderboard");
  const id = Number(formData.get("id"));
  const approve = formData.get("decisao") === "aprovar";
  const db = await getDb();
  const [req] = await db.select().from(schema.deckChangeRequests).where(eq(schema.deckChangeRequests.id, id));
  if (req && req.status === "pendente") {
    if (approve && (await ownedVersion(req.toVersionId, req.playerId))) {
      await db.update(schema.results).set({ deckVersionId: req.toVersionId }).where(eq(schema.results.id, req.resultId));
    }
    await db
      .update(schema.deckChangeRequests)
      .set({ status: approve ? "aprovado" : "recusado", decidedAt: new Date() })
      .where(eq(schema.deckChangeRequests.id, id));
    await notify([req.playerId], approve ? "Sua troca de deck foi aprovada." : "Sua troca de deck foi recusada.", "/meus-jogos");
    revalidatePath("/meus-jogos");
    revalidatePath("/leaderboard");
    revalidatePath(`/jogadores/${req.playerId}`);
  }
  redirect("/organizador/pedidos");
}

async function ownDeck(deckId: number) {
  const player = await requirePlayer();
  const db = await getDb();
  const [deck] = await db.select().from(schema.decks).where(and(eq(schema.decks.id, deckId), eq(schema.decks.playerId, player.id)));
  return deck;
}

/** Renomeia um deck do próprio jogador. */
export async function renameDeck(formData: FormData) {
  const deckId = Number(formData.get("deckId"));
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const deck = await ownDeck(deckId);
  if (deck && name) {
    const db = await getDb();
    await db.update(schema.decks).set({ name }).where(eq(schema.decks.id, deckId));
    revalidatePath("/", "layout");
  }
  redirect(`/meus-decks?deck=${deckId}`);
}

/** Deixa a lista do deck privada ou pública. */
export async function toggleDeckPrivacy(formData: FormData) {
  const deckId = Number(formData.get("deckId"));
  const deck = await ownDeck(deckId);
  if (deck) {
    const db = await getDb();
    await db.update(schema.decks).set({ isPrivate: !deck.isPrivate }).where(eq(schema.decks.id, deckId));
    revalidatePath("/", "layout");
  }
  redirect(`/meus-decks?deck=${deckId}`);
}

/** Apaga um deck que nunca foi usado num dia de jogo. Deck já usado não pode ser apagado. */
export async function deleteDeck(formData: FormData) {
  const deckId = Number(formData.get("deckId"));
  const deck = await ownDeck(deckId);
  if (!deck) redirect("/meus-decks");
  const db = await getDb();
  const [used] = await db
    .select({ id: schema.results.id })
    .from(schema.results)
    .innerJoin(schema.deckVersions, eq(schema.deckVersions.id, schema.results.deckVersionId))
    .where(eq(schema.deckVersions.deckId, deckId))
    .limit(1);
  if (used) redirect(`/meus-decks?deck=${deckId}&erro=usado`);
  await db.delete(schema.decks).where(eq(schema.decks.id, deckId));
  revalidatePath("/meus-decks");
  redirect("/meus-decks?ok=apagado");
}

/** Define o arquétipo do deck (texto livre, com sugestões na tela). */
export async function setDeckArchetype(formData: FormData) {
  const deckId = Number(formData.get("deckId"));
  const archetype = String(formData.get("archetype") ?? "").trim().slice(0, 40);
  if (await ownDeck(deckId)) {
    const db = await getDb();
    await db.update(schema.decks).set({ archetype: archetype || null }).where(eq(schema.decks.id, deckId));
    revalidatePath("/", "layout");
  }
  redirect(`/meus-decks?deck=${deckId}`);
}

/** Guarda as notas pessoais do deck. Só o dono vê. */
export async function saveDeckNotes(formData: FormData) {
  const deckId = Number(formData.get("deckId"));
  const notes = String(formData.get("notes") ?? "").slice(0, 4000);
  if (await ownDeck(deckId)) {
    const db = await getDb();
    await db.update(schema.decks).set({ notes }).where(eq(schema.decks.id, deckId));
    revalidatePath("/meus-decks");
  }
  redirect(`/meus-decks?deck=${deckId}&ok=notas`);
}

/** Marca (ou desmarca) o deck principal, que aparece em destaque no perfil. */
export async function toggleMainDeck(formData: FormData) {
  const deckId = Number(formData.get("deckId"));
  const deck = await ownDeck(deckId);
  if (deck) {
    const db = await getDb();
    await db.update(schema.decks).set({ isMain: false }).where(eq(schema.decks.playerId, deck.playerId));
    if (!deck.isMain) await db.update(schema.decks).set({ isMain: true }).where(eq(schema.decks.id, deckId));
    revalidatePath("/", "layout");
  }
  redirect(`/meus-decks?deck=${deckId}`);
}

/** Cria um deck novo com as cartas da versão atual, para montar uma variante. */
export async function duplicateDeck(formData: FormData) {
  const deckId = Number(formData.get("deckId"));
  const deck = await ownDeck(deckId);
  if (!deck) redirect("/meus-decks");
  const db = await getDb();
  const [latest] = await db
    .select()
    .from(schema.deckVersions)
    .where(eq(schema.deckVersions.deckId, deckId))
    .orderBy(desc(schema.deckVersions.version))
    .limit(1);
  if (!latest) redirect(`/meus-decks?deck=${deckId}`);
  const [copy] = await db
    .insert(schema.decks)
    .values({
      playerId: deck.playerId,
      name: `${deck.name} (cópia)`.slice(0, 80),
      source: "texto",
      archetype: deck.archetype,
      isPrivate: deck.isPrivate,
    })
    .returning();
  await db.insert(schema.deckVersions).values({
    deckId: copy.id,
    version: 1,
    cards: latest.cards,
    hash: latest.hash,
    cryptCount: latest.cryptCount,
    libraryCount: latest.libraryCount,
  });
  revalidatePath("/meus-decks");
  redirect(`/meus-decks?deck=${copy.id}&ok=duplicado`);
}

const LATE_REASON = "Versão do deck criada depois de a mesa começar.";

/** Declara na mesa, antes de o relógio começar, o deck que vai jogar (o organizador pode declarar por qualquer um). */
export async function declareDeck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const gameDayId = Number(formData.get("gameDayId"));
  const round = Number(formData.get("round"));
  const tableNumber = Number(formData.get("tableNumber"));
  const playerId = Number(formData.get("playerId")) || player.id;
  const deckVersionId = Number(formData.get("deckVersionId"));
  if (playerId !== player.id && !player.isOrganizer) return { error: "Só o organizador declara pelos outros." };
  const db = await getDb();
  const [seat] = await db
    .select()
    .from(schema.tableSeats)
    .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.round, round), eq(schema.tableSeats.tableNumber, tableNumber), eq(schema.tableSeats.playerId, playerId)));
  if (!seat) return { error: "Esse jogador não está nesta mesa." };
  const [clock] = await db
    .select()
    .from(schema.tableClocks)
    .where(and(eq(schema.tableClocks.gameDayId, gameDayId), eq(schema.tableClocks.round, round), eq(schema.tableClocks.tableNumber, tableNumber)));
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (clock?.startedAt && !player.isOrganizer && (seat.deckVersionId || day?.kind === "torneio")) return { error: "A partida já começou: o deck ficou como estava. Se precisar trocar, fale com o organizador." };
  if (!(await ownedVersion(deckVersionId, playerId))) return { error: "Escolha um dos decks do jogador." };
  if (clock?.startedAt && !player.isOrganizer && !(await versionBefore(deckVersionId, clock.startedAt))) return { error: "Esta versão do deck entrou no site depois de a partida começar. Peça para o organizador informar." };
  if (day?.kind === "torneio") {
    // Deck legal (regras 4.1 e 6.2): cripta 12+, biblioteca de 60 a 90, grupos vizinhos e nada banido.
    const [v] = await db.select({ cards: schema.deckVersions.cards }).from(schema.deckVersions).where(eq(schema.deckVersions.id, deckVersionId));
    const cards = v?.cards ?? [];
    const errors = deckLegality(cards, await cryptInfo(cards.map((c) => c.id))).filter((i) => i.level === "erro");
    if (errors.length) return { error: `Deck fora das regras da VEKN: ${errors.map((e) => e.text).join(" ")}` };
    // Mesmo deck em todas as rodadas, salvo torneio multi-deck (regra 3.1.5).
    if (!day.multiDeck) {
      const earlier = await db
        .select({ round: schema.tableSeats.round, versionId: schema.tableSeats.deckVersionId })
        .from(schema.tableSeats)
        .where(and(eq(schema.tableSeats.gameDayId, gameDayId), eq(schema.tableSeats.playerId, playerId)));
      const first = earlier.filter((e) => e.versionId && e.round < round).sort((a, b) => a.round - b.round)[0];
      if (first && first.versionId !== deckVersionId) return { error: "Neste torneio o deck fica o mesmo em todas as rodadas (regra 3.1.5). Declare o deck da 1ª rodada." };
      // Deck entregue antes do torneio: é ele que vale na mesa.
      const [signup] = await db
        .select({ versionId: schema.eventSignups.deckVersionId })
        .from(schema.eventSignups)
        .where(and(eq(schema.eventSignups.gameDayId, gameDayId), eq(schema.eventSignups.playerId, playerId)));
      if (signup?.versionId && signup.versionId !== deckVersionId) return { error: "Este deck não é o que foi entregue antes do torneio. Declare o deck entregue." };
    }
  }
  await db.update(schema.tableSeats).set({ deckVersionId, declaredAt: new Date() }).where(eq(schema.tableSeats.id, seat.id));
  if (clock?.validatedAt) {
    await applyDeclaredDecks(gameDayId);
    for (const p of ["/leaderboard", "/meus-jogos"]) revalidatePath(p);
  }
  revalidatePath(`/mesa/${gameDayId}/${round}/${tableNumber}`);
  return { message: "Deck declarado." };
}

/** Deck legal para torneio da VEKN: cripta 12+, biblioteca de 60 a 90, grupos vizinhos e nada banido. */
async function legalityErrors(versionId: number): Promise<string[]> {
  const db = await getDb();
  const [v] = await db.select({ cards: schema.deckVersions.cards }).from(schema.deckVersions).where(eq(schema.deckVersions.id, versionId));
  const cards = v?.cards ?? [];
  return deckLegality(cards, await cryptInfo(cards.map((c) => c.id)))
    .filter((i) => i.level === "erro")
    .map((i) => i.text);
}

/** Entrega o deck antes do torneio. Fica fechado: só o organizador vê, e os outros só depois do fim. */
export async function submitTournamentDeck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const gameDayId = Number(formData.get("gameDayId"));
  const deckId = Number(formData.get("deckId"));
  const db = await getDb();
  const [day] = await db.select().from(schema.gameDays).where(eq(schema.gameDays.id, gameDayId));
  if (!day || day.kind !== "torneio") return { error: "Torneio não encontrado." };
  const where = and(eq(schema.eventSignups.gameDayId, gameDayId), eq(schema.eventSignups.playerId, player.id));
  const [signup] = await db.select().from(schema.eventSignups).where(where);
  if (!signup) return { error: "Inscreva-se no torneio antes de entregar o deck." };
  const [started] = await db.select({ id: schema.tableSeats.id }).from(schema.tableSeats).where(eq(schema.tableSeats.gameDayId, gameDayId)).limit(1);
  if (started) return { error: "A 1ª rodada já saiu: o deck ficou como estava. Fale com o organizador." };
  const [deck] = await db.select().from(schema.decks).where(and(eq(schema.decks.id, deckId), eq(schema.decks.playerId, player.id)));
  if (!deck) return { error: "Escolha um dos seus decks." };
  const [latest] = await db.select({ id: schema.deckVersions.id }).from(schema.deckVersions).where(eq(schema.deckVersions.deckId, deckId)).orderBy(desc(schema.deckVersions.id)).limit(1);
  if (!latest) return { error: "Esse deck ainda não tem lista." };
  const errors = await legalityErrors(latest.id);
  if (errors.length) return { error: `Deck fora das regras da VEKN: ${errors.join(" ")}` };
  await db.update(schema.eventSignups).set({ deckVersionId: latest.id, deckSubmittedAt: new Date() }).where(where);
  await logAction(player.id, "torneio.deck", `entregou o deck ${deck.name} para o torneio ${day.tournamentName}`, gameDayId);
  revalidatePath(`/torneios/${gameDayId}`);
  return { message: `Deck entregue: ${deck.name}. Ninguém vê a lista até o fim do torneio.` };
}

/** Liga ou desliga o empréstimo do deck para novatos. */
export async function toggleLendable(formData: FormData) {
  const deckId = Number(formData.get("deckId"));
  const deck = await ownDeck(deckId);
  if (deck) {
    const db = await getDb();
    await db.update(schema.decks).set({ lendable: !deck.lendable }).where(eq(schema.decks.id, deckId));
    revalidatePath("/emprestimo");
  }
  redirect(`/meus-decks?deck=${deckId}`);
}

/** Pede um deck emprestado: o dono recebe o aviso e combina com quem pediu. */
export async function requestLoan(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const player = await requirePlayer();
  const deckId = Number(formData.get("deckId"));
  const db = await getDb();
  const [deck] = await db.select().from(schema.decks).where(and(eq(schema.decks.id, deckId), eq(schema.decks.lendable, true)));
  if (!deck) return { error: "Esse deck não está mais disponível para empréstimo." };
  if (deck.playerId === player.id) return { error: "Esse deck é seu." };
  await notify([deck.playerId], `${player.name.split(" ")[0]} quer pegar emprestado o seu deck ${deck.name} no próximo encontro.`, `/jogadores/${player.id}`);
  await logAction(player.id, "deck.emprestimo", `pediu emprestado o deck ${deck.name}`);
  return { message: "Pedido enviado. O dono do deck vai combinar com você." };
}
