ALTER TABLE "game_days" ADD COLUMN "kind" text DEFAULT 'jogo' NOT NULL;--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "tournament_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "vekn_event_id" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "planned_rounds" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "final_round" integer;--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "seating_draw" boolean DEFAULT false NOT NULL;