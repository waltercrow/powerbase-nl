CREATE TABLE "card_offers" (
	"id" serial PRIMARY KEY NOT NULL,
	"request_id" integer NOT NULL,
	"player_id" integer NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"game_day_id" integer,
	"wants" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "card_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"player_id" integer NOT NULL,
	"card_name" text NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"offer" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'aberto' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "card_offers" ADD CONSTRAINT "card_offers_request_id_card_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."card_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_offers" ADD CONSTRAINT "card_offers_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_offers" ADD CONSTRAINT "card_offers_game_day_id_game_days_id_fk" FOREIGN KEY ("game_day_id") REFERENCES "public"."game_days"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_requests" ADD CONSTRAINT "card_requests_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "card_offers_request_player_idx" ON "card_offers" USING btree ("request_id","player_id");--> statement-breakpoint
CREATE INDEX "card_requests_status_idx" ON "card_requests" USING btree ("status");