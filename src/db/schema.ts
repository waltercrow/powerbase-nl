import { bigint, boolean, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { DeckCard } from "@/lib/krcg";

export const players = pgTable(
  "players",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    veknId: text("vekn_id").unique(),
    archonUid: text("archon_uid").unique(),
    accessCodeHash: text("access_code_hash"),
    /** E-mail de recuperação confirmado, cifrado; o hash serve para achar a conta por ele. */
    email: text("email"),
    emailHash: text("email_hash").unique(),
    /** Conta do Firebase (Google ou e-mail e senha) ligada a este jogador. */
    firebaseUid: text("firebase_uid").unique(),
    isOrganizer: boolean("is_organizer").notNull().default(false),
    active: boolean("active").notNull().default(true),
    /** Frase curta que aparece no perfil. */
    bio: text("bio").notNull().default(""),
    /** Clã favorito (nome em inglês, como no jogo). */
    favoriteClan: text("favorite_clan"),
    /** Conquista escolhida para aparecer ao lado do nome (chave da conquista). */
    featuredAward: text("featured_award"),
    /** Carta de capa do perfil. */
    coverCardName: text("cover_card_name"),
    coverCardImg: text("cover_card_img"),
    /** Decks importados já entram como lista privada. */
    newDecksPrivate: boolean("new_decks_private").notNull().default(false),
    /** Mostra o histórico de dias no perfil público. */
    showHistory: boolean("show_history").notNull().default(true),
    /** Meta pessoal de dias de jogo no ano. */
    yearGoal: integer("year_goal"),
    /** Aumenta para desconectar todos os aparelhos. */
    sessionVersion: integer("session_version").notNull().default(0),
    /** Quando o jogador pediu para excluir a conta. */
    deletionRequestedAt: timestamp("deletion_requested_at", { withTimezone: true }),
    /** Quando a conta foi excluída: os dados pessoais saem e os resultados ficam anônimos. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("players_access_code_idx").on(t.accessCodeHash)],
);

export const gameDays = pgTable("game_days", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  location: text("location").notNull().default(""),
  /** Horário de início (HH:MM), usado na agenda. Vazio quando não definido. */
  startTime: text("start_time").notNull().default(""),
  notes: text("notes").notNull().default(""),
  /** "jogo" (dia de jogo do grupo) ou "torneio". */
  kind: text("kind").notNull().default("jogo"),
  /** Torneio: nome, número do evento na VEKN, rodadas previstas e qual partida é a final. */
  tournamentName: text("tournament_name").notNull().default(""),
  veknEventId: text("vekn_event_id").notNull().default(""),
  plannedRounds: integer("planned_rounds").notNull().default(3),
  finalRound: integer("final_round"),
  /** Torneio: o site sorteia os lugares. Desligado, o organizador monta as mesas à mão. */
  seatingDraw: boolean("seating_draw").notNull().default(false),
  /** Torneio multi-deck (regra 3.1.5): cada jogador pode trocar de deck entre as rodadas. Desligado, o deck fica travado. */
  multiDeck: boolean("multi_deck").notNull().default(false),
  /** Torneio: premiação do vencedor e dos participantes, escrita ao criar. */
  winnerPrize: text("winner_prize").notNull().default(""),
  participantPrize: text("participant_prize").notNull().default(""),
  /** Convocação: vagas do torneio (vazio: sem limite). Quem se inscreve depois de lotar fica na lista de espera. */
  signupLimit: integer("signup_limit"),
  /** Segredo do QR code de check-in do torneio. */
  checkinToken: text("checkin_token"),
  /** Quando o organizador validou o dia. Antes disso o resultado é só parcial e não entra no placar oficial. */
  validatedAt: timestamp("validated_at", { withTimezone: true }),
  validatedBy: integer("validated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const decks = pgTable("decks", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id")
    .notNull()
    .references(() => players.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  source: text("source").notNull(),
  sourceUrl: text("source_url"),
  /** Lista privada: o nome do deck continua aparecendo, mas as cartas só o dono e o organizador veem. */
  isPrivate: boolean("is_private").notNull().default(false),
  /** Arquétipo escolhido pelo dono (Stealth Bleed, Wall...). */
  archetype: text("archetype"),
  /** Notas que só o dono vê. */
  notes: text("notes").notNull().default(""),
  /** Deck que aparece em destaque no perfil. No máximo um por jogador. */
  isMain: boolean("is_main").notNull().default(false),
  /** O dono empresta este deck para um novato jogar na noite. */
  lendable: boolean("lendable").notNull().default(false),
  /** Última vez que o site conferiu a lista na origem (VDB, Amaranth...). */
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const deckVersions = pgTable("deck_versions", {
  id: serial("id").primaryKey(),
  deckId: integer("deck_id")
    .notNull()
    .references(() => decks.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  cards: jsonb("cards").$type<DeckCard[]>().notNull(),
  hash: text("hash").notNull(),
  cryptCount: integer("crypt_count").notNull(),
  libraryCount: integer("library_count").notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
});

export const results = pgTable(
  "results",
  {
    id: serial("id").primaryKey(),
    gameDayId: integer("game_day_id")
      .notNull()
      .references(() => gameDays.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    tables: integer("tables").notNull(),
    vp: doublePrecision("vp").notNull(),
    gw: integer("gw").notNull(),
    /** Tournament points (TP) do dia: pela colocação em VP em cada mesa (60, 48, 36, 24, 12). */
    tp: doublePrecision("tp").notNull().default(0),
    deckVersionId: integer("deck_version_id").references(() => deckVersions.id, {
      onDelete: "set null",
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("results_day_player_idx").on(t.gameDayId, t.playerId)],
);

/** Foto do jogador (JPEG quadrado, já reduzido no navegador): arquivo no Vercel Blob (blobPath) ou base64 em data. */
export const playerPhotos = pgTable("player_photos", {
  playerId: integer("player_id")
    .primaryKey()
    .references(() => players.id, { onDelete: "cascade" }),
  data: text("data").notNull(),
  blobPath: text("blob_path"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Dias em que o jogador marcou que pode jogar (o "voto" no calendário). */
export const availability = pgTable(
  "availability",
  {
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.playerId, t.date] }), index("availability_date_idx").on(t.date)],
);

/** Conquistas de jogadas de V:TES entregues pelo organizador. Podem se repetir. */
export const playerAwards = pgTable(
  "player_awards",
  {
    id: serial("id").primaryKey(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    award: text("award").notNull(),
    gameDayId: integer("game_day_id").references(() => gameDays.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    /** Data do feito, quando não é ligado a um dia de jogo (entrega pela aba Conquistas). */
    date: date("date", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("player_awards_player_idx").on(t.playerId)],
);

/** Conquistas criadas pelo organizador, além das que vêm prontas no código. Chave nas entregas: "c<id>". */
export const achievementDefs = pgTable("achievement_defs", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Pedido do jogador para trocar o deck de um dia já travado. O organizador aprova ou recusa. */
export const deckChangeRequests = pgTable(
  "deck_change_requests",
  {
    id: serial("id").primaryKey(),
    resultId: integer("result_id")
      .notNull()
      .references(() => results.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    fromVersionId: integer("from_version_id").references(() => deckVersions.id, { onDelete: "set null" }),
    toVersionId: integer("to_version_id")
      .notNull()
      .references(() => deckVersions.id, { onDelete: "cascade" }),
    reason: text("reason").notNull().default(""),
    /** pendente, aprovado ou recusado */
    status: text("status").notNull().default("pendente"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [index("deck_change_requests_status_idx").on(t.status)],
);

/** Avisos do sininho. */
export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    href: text("href").notNull().default(""),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_player_idx").on(t.playerId, t.readAt)],
);

/** Quem sentou em qual mesa num dia de jogo. round é a partida da noite (1ª, 2ª...), tableNumber a mesa dentro dela. O VP é lançado depois. */
export const tableSeats = pgTable(
  "table_seats",
  {
    id: serial("id").primaryKey(),
    gameDayId: integer("game_day_id")
      .notNull()
      .references(() => gameDays.id, { onDelete: "cascade" }),
    round: integer("round").notNull().default(1),
    tableNumber: integer("table_number").notNull(),
    seat: integer("seat").notNull(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    vp: doublePrecision("vp"),
    /** Resultado do d30 no sorteio dos lugares. Sem valor: quem venceu a mesa anterior e escolheu o lugar, ou sorteio antigo. */
    roll: integer("roll"),
    /** Hora em que o jogador foi eliminado da mesa (vazio: ainda na mesa). */
    outAt: timestamp("out_at", { withTimezone: true }),
    /** Quem ganhou o VP pela eliminação: o predador no momento em que o jogador saiu (ou quem a carta mandou). */
    oustedBy: integer("ousted_by"),
    /** Saiu com Withdraw: leva ½ VP e ninguém ganha VP pela saída dele. */
    withdrew: boolean("withdrew").notNull().default(false),
    /** O jogador confirmou o resultado da mesa no celular. */
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    /** O jogador contestou o resultado: o motivo fica aqui até o organizador validar. */
    contest: text("contest").notNull().default(""),
    /** Deck declarado na mesa antes de começar: a versão exata daquele momento. */
    deckVersionId: integer("deck_version_id").references(() => deckVersions.id, { onDelete: "set null" }),
    declaredAt: timestamp("declared_at", { withTimezone: true }),
  },
  (t) => [index("table_seats_day_idx").on(t.gameDayId)],
);

/** Relógio de cada mesa (tempo de partida, 2 horas por padrão). O tempo corrido é calculado a partir destes campos. */
export const tableClocks = pgTable(
  "table_clocks",
  {
    gameDayId: integer("game_day_id")
      .notNull()
      .references(() => gameDays.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    tableNumber: integer("table_number").notNull(),
    durationMin: integer("duration_min").notNull().default(120),
    startedAt: timestamp("started_at", { withTimezone: true }),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    /** Milissegundos já passados em pausa. */
    pausedMs: integer("paused_ms").notNull().default(0),
    /** Campeão declarado na tela da mesa (vale no lugar da conta por VP). */
    championId: integer("champion_id"),
    /** Quando a mesa foi encerrada. */
    endedAt: timestamp("ended_at", { withTimezone: true }),
    /** Quem abriu a mesa pela tela Jogar (vazio: mesa do sorteio do organizador). */
    createdBy: integer("created_by"),
    /** Quantos lugares a mesa tem, escolhido ao abrir (2 a 8). Vazio: 5, ou 6 quando os 5 ocupam. */
    seatCount: integer("seat_count"),
    /** Um jogador encerrou e mandou para o organizador validar. */
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    submittedBy: integer("submitted_by"),
    /** O organizador validou: a mesa entra no placar oficial e fica congelada. */
    validatedAt: timestamp("validated_at", { withTimezone: true }),
    validatedBy: integer("validated_by"),
    /** Como o campeão venceu: bleed, combate, voto, tempo ou outro. */
    winMethod: text("win_method"),
    /** Quando a mesa recebeu o aviso de "faltam 10 minutos". */
    timeWarnedAt: timestamp("time_warned_at", { withTimezone: true }),
    /** Último chamado de juiz feito nesta mesa. */
    judgeCalledAt: timestamp("judge_called_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.gameDayId, t.round, t.tableNumber] })],
);

/** Cartas que o jogador tem para trocar ou procura. */
export const trades = pgTable(
  "trades",
  {
    id: serial("id").primaryKey(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    /** tenho ou procuro */
    kind: text("kind").notNull(),
    cardName: text("card_name").notNull(),
    count: integer("count").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("trades_card_idx").on(t.cardName)],
);

/** Mural de cartas do Market Square: o jogador pede uma carta e diz se oferece algo em troca. */
export const cardRequests = pgTable(
  "card_requests",
  {
    id: serial("id").primaryKey(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    cardName: text("card_name").notNull(),
    count: integer("count").notNull().default(1),
    /** O que oferece em troca. Vazio quando não oferece nada. */
    offer: text("offer").notNull().default(""),
    /** aberto ou combinado */
    status: text("status").notNull().default("aberto"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [index("card_requests_status_idx").on(t.status)],
);

/** Resposta a um pedido: quantas cópias a pessoa leva, em que dia de jogo e o que quer em troca. */
export const cardOffers = pgTable(
  "card_offers",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id")
      .notNull()
      .references(() => cardRequests.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    count: integer("count").notNull().default(1),
    gameDayId: integer("game_day_id").references(() => gameDays.id, { onDelete: "set null" }),
    /** O que quer em troca. Vazio quando não quer nada. */
    wants: text("wants").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("card_offers_request_player_idx").on(t.requestId, t.playerId)],
);

/** Unidades do curso da aba Aprender que o jogador concluiu. */
export const learnProgress = pgTable(
  "learn_progress",
  {
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    unit: text("unit").notNull(),
    doneAt: timestamp("done_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.playerId, t.unit] })],
);

export type Player = typeof players.$inferSelect;
export type GameDay = typeof gameDays.$inferSelect;
export type Result = typeof results.$inferSelect;
export type Deck = typeof decks.$inferSelect;
export type DeckVersion = typeof deckVersions.$inferSelect;

/** Registro de quem fez o quê: ações do organizador e dos jogadores nas mesas. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    /** Quem fez (vazio: o próprio site, como a exclusão automática de conta). */
    actorId: integer("actor_id").references(() => players.id, { onDelete: "set null" }),
    /** Tipo curto da ação, ex.: mesa.eliminar, jogador.editar. */
    action: text("action").notNull(),
    /** Frase pronta para ler. */
    summary: text("summary").notNull(),
    gameDayId: integer("game_day_id").references(() => gameDays.id, { onDelete: "set null" }),
  },
  (t) => [index("audit_log_at_idx").on(t.at), index("audit_log_day_idx").on(t.gameDayId)],
);

/** Configurações gerais do playgroup (chave e valor). */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Campeonatos e torneios da temporada (nome, mês e espólios editáveis pelo organizador).
 * kind: "pontos" (pontos corridos do ano inteiro), "torneio" (torneio grande de um mês) ou "anual" (o campeonato grande do ano).
 */
export const championships = pgTable(
  "championships",
  {
    id: serial("id").primaryKey(),
    year: integer("year").notNull(),
    kind: text("kind").notNull().default("torneio"),
    name: text("name").notNull(),
    /** Mês do evento (1 a 12). Vazio para os pontos corridos, que valem o ano inteiro. */
    month: integer("month"),
    description: text("description").notNull().default(""),
    /** Espólios: o que o campeão leva e o que quem participa leva. Sem valores em dinheiro. */
    winnerPrize: text("winner_prize").notNull().default(""),
    participantPrize: text("participant_prize").notNull().default(""),
    /** Dia de jogo em que o evento aconteceu (para mostrar o resultado). */
    gameDayId: integer("game_day_id").references(() => gameDays.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("championships_year_idx").on(t.year)],
);

/** Convocação: inscrição dos jogadores num torneio pelo site. */
export const eventSignups = pgTable(
  "event_signups",
  {
    gameDayId: integer("game_day_id")
      .notNull()
      .references(() => gameDays.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Presença confirmada pelo QR code da loja. */
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    /** Deck entregue antes do torneio: fica fechado para os outros até o fim. */
    deckVersionId: integer("deck_version_id").references(() => deckVersions.id, { onDelete: "set null" }),
    deckSubmittedAt: timestamp("deck_submitted_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.gameDayId, t.playerId] })],
);

/** Imagens enviadas no Elysium, no Conclave e no Galeria da noite (JPEG reduzido no navegador, em base64). */
export const uploads = pgTable("uploads", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").references(() => players.id, { onDelete: "set null" }),
  data: text("data").notNull(),
  blobPath: text("blob_path"),
  width: integer("width").notNull().default(0),
  height: integer("height").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Posts da comunidade. kind "mural" (Elysium, recados e combinados) ou "forum" (Conclave, com categoria e título).
 * Resposta: parentId aponta para o post de cima.
 */
export const posts = pgTable(
  "posts",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(),
    category: text("category").notNull().default(""),
    parentId: integer("parent_id"),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    title: text("title").notNull().default(""),
    body: text("body").notNull(),
    images: jsonb("images").$type<number[]>().notNull().default([]),
    /** Fixado pelo organizador (combinados do grupo). */
    pinned: boolean("pinned").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (t) => [index("posts_kind_idx").on(t.kind, t.createdAt), index("posts_parent_idx").on(t.parentId)],
);

/** Votos do Conclave (+1 ou -1 por jogador e post). */
export const postVotes = pgTable(
  "post_votes",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    value: integer("value").notNull(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.playerId] })],
);

/** Sussurros: conversas (duas pessoas ou um grupo com nome). */
export const chatThreads = pgTable("chat_threads", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().default(""),
  createdBy: integer("created_by"),
  lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const chatMembers = pgTable(
  "chat_members",
  {
    threadId: integer("thread_id")
      .notNull()
      .references(() => chatThreads.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.threadId, t.playerId] }), index("chat_members_player_idx").on(t.playerId)],
);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: serial("id").primaryKey(),
    threadId: integer("thread_id")
      .notNull()
      .references(() => chatThreads.id, { onDelete: "cascade" }),
    playerId: integer("player_id").references(() => players.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("chat_messages_thread_idx").on(t.threadId, t.createdAt)],
);

/* ---------- Bloco da retrospectiva ---------- */

/** Galeria da noite: fotos de um dia de jogo. */
export const dayPhotos = pgTable(
  "day_photos",
  {
    id: serial("id").primaryKey(),
    gameDayId: integer("game_day_id")
      .notNull()
      .references(() => gameDays.id, { onDelete: "cascade" }),
    uploadId: integer("upload_id")
      .notNull()
      .references(() => uploads.id, { onDelete: "cascade" }),
    playerId: integer("player_id").references(() => players.id, { onDelete: "set null" }),
    caption: text("caption").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("day_photos_day_idx").on(t.gameDayId)],
);

/** Diário de caçada: uma frase de cada jogador sobre a mesa que jogou. */
export const tableNotes = pgTable(
  "table_notes",
  {
    gameDayId: integer("game_day_id")
      .notNull()
      .references(() => gameDays.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    tableNumber: integer("table_number").notNull(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gameDayId, t.round, t.tableNumber, t.playerId] })],
);

/** Momentos da temporada: lances marcados pelo organizador. */
export const moments = pgTable("moments", {
  id: serial("id").primaryKey(),
  year: integer("year").notNull(),
  date: date("date", { mode: "string" }).notNull(),
  title: text("title").notNull(),
  text: text("text").notNull().default(""),
  uploadId: integer("upload_id").references(() => uploads.id, { onDelete: "set null" }),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Prêmios do Sabá e Cartas malditas: um voto por jogador em cada categoria do ano. */
export const retroVotes = pgTable(
  "retro_votes",
  {
    year: integer("year").notNull(),
    category: text("category").notNull(),
    voterId: integer("voter_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    /** Id do jogador ou do deck, ou o nome da carta (Cartas malditas). */
    choice: text("choice").notNull(),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.year, t.category, t.voterId] })],
);

/** Cápsula do tempo: a previsão de cada jogador para a temporada, aberta na retrospectiva. */
export const predictions = pgTable(
  "predictions",
  {
    year: integer("year").notNull(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.year, t.playerId] })],
);

/** Chamado: os aparelhos em que o jogador ligou os avisos no celular (Web Push). */
export const pushSubscriptions = pgTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  playerId: integer("player_id")
    .notNull()
    .references(() => players.id, { onDelete: "cascade" }),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Torneio: quem faltou a uma rodada (atraso de 15 minutos) ou desistiu do torneio. Conta como derrota na rodada (regras 3.1.4 e 3.3). */
export const tournamentAbsences = pgTable(
  "tournament_absences",
  {
    gameDayId: integer("game_day_id")
      .notNull()
      .references(() => gameDays.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    /** "ausente" (não chegou a tempo) ou "desistiu" (saiu do torneio). */
    kind: text("kind").notNull().default("ausente"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gameDayId, t.round, t.playerId] })],
);

/** Coleção do jogador: quantas cópias de cada carta ele tem. */
export const collection = pgTable(
  "collection",
  {
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    cardName: text("card_name").notNull(),
    count: integer("count").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.playerId, t.cardName] })],
);

/** Chaves de acesso (passkeys) do jogador: entra com digital, rosto ou PIN do aparelho. Aqui só fica a parte pública. */
export const passkeys = pgTable(
  "passkeys",
  {
    /** Id da credencial, em base64url. */
    id: text("id").primaryKey(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    /** Chave pública (COSE), em base64url. */
    publicKey: text("public_key").notNull(),
    counter: bigint("counter", { mode: "number" }).notNull().default(0),
    transports: text("transports").array().notNull().default([]),
    /** Aparelho em que foi criada, para o jogador reconhecer na lista. */
    label: text("label").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [index("passkeys_player_idx").on(t.playerId)],
);

/** Desafios do login por chave de acesso. Cada um vale uma vez e por poucos minutos. */
export const webauthnChallenges = pgTable("webauthn_challenges", {
  challenge: text("challenge").primaryKey(),
  /** "entrar", "criar" ou "confirmar". */
  kind: text("kind").notNull(),
  playerId: integer("player_id").references(() => players.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** Códigos de recuperação: cada um abre a conta uma única vez. Guardados só como hash. */
export const recoveryCodes = pgTable(
  "recovery_codes",
  {
    hash: text("hash").primaryKey(),
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
  },
  (t) => [index("recovery_codes_player_idx").on(t.playerId)],
);

/** Tentativas erradas de entrar com código, por endereço de rede (guardado só como hash). */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    ipHash: text("ip_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_ip_idx").on(t.ipHash, t.createdAt)],
);

/** Senha escolhida pelo jogador, sempre com um segundo fator: aplicativo autenticador ou e-mail (um dos dois). */
export const passwordLogins = pgTable("password_logins", {
  playerId: integer("player_id")
    .primaryKey()
    .references(() => players.id, { onDelete: "cascade" }),
  /** scrypt: "sal.hash". */
  passwordHash: text("password_hash").notNull(),
  /** Segredo do autenticador, cifrado. */
  totpSecret: text("totp_secret"),
  /** E-mail confirmado que recebe os códigos, cifrado. */
  email: text("email"),
  /** Último intervalo de 30 segundos usado: um código não serve duas vezes. */
  lastStep: integer("last_step").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Códigos de 6 números mandados por e-mail. Um por jogador e finalidade, guardado só como hash. */
export const emailCodes = pgTable(
  "email_codes",
  {
    playerId: integer("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    /** "entrar" ou "vincular" (confirmar o e-mail). */
    kind: text("kind").notNull(),
    hash: text("hash").notNull(),
    /** E-mail que recebeu o código, cifrado. */
    email: text("email").notNull(),
    tries: integer("tries").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.playerId, t.kind] })],
);

/** Códigos mandados a quem está recuperando ou pedindo acesso, antes de entrar. */
export const emailChallenges = pgTable("email_challenges", {
  emailHash: text("email_hash").primaryKey(),
  codeHash: text("code_hash").notNull(),
  tries: integer("tries").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** Pedidos de acesso à espera de o organizador reconhecer a pessoa: por e-mail já confirmado ou pelo aparelho. */
export const accessRequests = pgTable("access_requests", {
  id: serial("id").primaryKey(),
  /** Um pedido por e-mail. */
  emailHash: text("email_hash").unique(),
  email: text("email"),
  /** Conta do Firebase que confirmou o e-mail. */
  firebaseUid: text("firebase_uid"),
  /** Pedido sem e-mail: hash do segredo guardado no aparelho que pediu. Só ele entra depois de liberado. */
  deviceHash: text("device_hash").unique(),
  /** Número que a pessoa vê e o organizador confere. */
  matchCode: text("match_code"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  /** Vazio para quem é novo no grupo. */
  playerId: integer("player_id").references(() => players.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
