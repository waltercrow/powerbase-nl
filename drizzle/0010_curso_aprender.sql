CREATE TABLE "learn_progress" (
	"player_id" integer NOT NULL,
	"unit" text NOT NULL,
	"done_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learn_progress_player_id_unit_pk" PRIMARY KEY("player_id","unit")
);
--> statement-breakpoint
ALTER TABLE "learn_progress" ADD CONSTRAINT "learn_progress_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;