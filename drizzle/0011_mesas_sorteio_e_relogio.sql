CREATE TABLE "table_clocks" (
	"game_day_id" integer NOT NULL,
	"round" integer NOT NULL,
	"table_number" integer NOT NULL,
	"duration_min" integer DEFAULT 120 NOT NULL,
	"started_at" timestamp with time zone,
	"paused_at" timestamp with time zone,
	"paused_ms" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "table_clocks_game_day_id_round_table_number_pk" PRIMARY KEY("game_day_id","round","table_number")
);
--> statement-breakpoint
ALTER TABLE "table_seats" ADD COLUMN "roll" integer;--> statement-breakpoint
ALTER TABLE "table_clocks" ADD CONSTRAINT "table_clocks_game_day_id_game_days_id_fk" FOREIGN KEY ("game_day_id") REFERENCES "public"."game_days"("id") ON DELETE cascade ON UPDATE no action;