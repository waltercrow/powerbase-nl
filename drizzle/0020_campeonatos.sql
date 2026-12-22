CREATE TABLE "championships" (
	"id" serial PRIMARY KEY NOT NULL,
	"year" integer NOT NULL,
	"kind" text DEFAULT 'torneio' NOT NULL,
	"name" text NOT NULL,
	"month" integer,
	"description" text DEFAULT '' NOT NULL,
	"winner_prize" text DEFAULT '' NOT NULL,
	"participant_prize" text DEFAULT '' NOT NULL,
	"game_day_id" integer,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "championships" ADD CONSTRAINT "championships_game_day_id_game_days_id_fk" FOREIGN KEY ("game_day_id") REFERENCES "public"."game_days"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "championships_year_idx" ON "championships" USING btree ("year");--> statement-breakpoint
INSERT INTO "championships" ("year", "kind", "name", "month", "description", "sort_order") VALUES
  (2027, 'pontos', 'A Jyhad', NULL, 'Os pontos corridos do ano: todos os jogos de todos os meses somam no placar. Quem termina em 1º é o Matusalém do Ano.', 0),
  (2027, 'torneio', 'Conclave I', 3, 'Torneio grande do primeiro trimestre.', 1),
  (2027, 'torneio', 'Conclave II', 6, 'Torneio grande do segundo trimestre.', 2),
  (2027, 'torneio', 'Conclave III', 9, 'Torneio grande do terceiro trimestre.', 3),
  (2027, 'anual', 'Gehenna', 12, 'O campeonato grande do ano, com troféu. Fecha A Jyhad e coroa o Matusalém do Ano.', 4);
