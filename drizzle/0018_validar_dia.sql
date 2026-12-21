ALTER TABLE "game_days" ADD COLUMN "validated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "game_days" ADD COLUMN "validated_by" integer;--> statement-breakpoint
-- Dias que já tinham resultado antes desta mudança continuam no placar oficial.
UPDATE "game_days" SET "validated_at" = now() WHERE "id" IN (SELECT DISTINCT "game_day_id" FROM "results");
