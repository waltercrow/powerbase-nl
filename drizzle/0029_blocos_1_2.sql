CREATE TABLE "collection" (
	"player_id" integer NOT NULL,
	"card_name" text NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "collection_player_id_card_name_pk" PRIMARY KEY("player_id","card_name")
);
--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "lendable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "event_signups" ADD COLUMN "checked_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_signups" ADD COLUMN "deck_version_id" integer;--> statement-breakpoint
ALTER TABLE "event_signups" ADD COLUMN "deck_submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "checkin_token" text;--> statement-breakpoint
ALTER TABLE "table_clocks" ADD COLUMN "time_warned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "table_clocks" ADD COLUMN "judge_called_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "table_seats" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "table_seats" ADD COLUMN "contest" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "collection" ADD CONSTRAINT "collection_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_signups" ADD CONSTRAINT "event_signups_deck_version_id_deck_versions_id_fk" FOREIGN KEY ("deck_version_id") REFERENCES "public"."deck_versions"("id") ON DELETE set null ON UPDATE no action;