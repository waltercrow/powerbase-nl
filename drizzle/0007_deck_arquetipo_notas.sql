ALTER TABLE "decks" ADD COLUMN "archetype" text;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "is_main" boolean DEFAULT false NOT NULL;