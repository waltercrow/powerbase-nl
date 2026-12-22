ALTER TABLE "table_seats" ADD COLUMN "deck_version_id" integer;--> statement-breakpoint
ALTER TABLE "table_seats" ADD COLUMN "declared_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "table_seats" ADD CONSTRAINT "table_seats_deck_version_id_deck_versions_id_fk" FOREIGN KEY ("deck_version_id") REFERENCES "public"."deck_versions"("id") ON DELETE set null ON UPDATE no action;