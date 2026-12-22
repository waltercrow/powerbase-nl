CREATE TABLE "event_signups" (
	"game_day_id" integer NOT NULL,
	"player_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_signups_game_day_id_player_id_pk" PRIMARY KEY("game_day_id","player_id")
);
--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "signup_limit" integer;--> statement-breakpoint
ALTER TABLE "event_signups" ADD CONSTRAINT "event_signups_game_day_id_game_days_id_fk" FOREIGN KEY ("game_day_id") REFERENCES "public"."game_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_signups" ADD CONSTRAINT "event_signups_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;