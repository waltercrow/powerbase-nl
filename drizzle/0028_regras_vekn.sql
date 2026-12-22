CREATE TABLE "tournament_absences" (
	"game_day_id" integer NOT NULL,
	"round" integer NOT NULL,
	"player_id" integer NOT NULL,
	"kind" text DEFAULT 'ausente' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tournament_absences_game_day_id_round_player_id_pk" PRIMARY KEY("game_day_id","round","player_id")
);
--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "multi_deck" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "winner_prize" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "participant_prize" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "table_seats" ADD COLUMN "withdrew" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tournament_absences" ADD CONSTRAINT "tournament_absences_game_day_id_game_days_id_fk" FOREIGN KEY ("game_day_id") REFERENCES "public"."game_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_absences" ADD CONSTRAINT "tournament_absences_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
DELETE FROM "championships" WHERE "year" = 2027 AND "game_day_id" IS NULL AND "winner_prize" = '' AND "participant_prize" = '' AND ("name", "description") IN (('A Jyhad', 'Os pontos corridos do ano: todos os jogos de todos os meses somam no placar. Quem termina em 1º é o Matusalém do Ano.'), ('Conclave I', 'Torneio grande do primeiro trimestre.'), ('Conclave II', 'Torneio grande do segundo trimestre.'), ('Conclave III', 'Torneio grande do terceiro trimestre.'), ('Gehenna', 'O campeonato grande do ano, com troféu. Fecha A Jyhad e coroa o Matusalém do Ano.'));
