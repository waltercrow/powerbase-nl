CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "table_clocks" ADD COLUMN "created_by" integer;--> statement-breakpoint
ALTER TABLE "table_clocks" ADD COLUMN "submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "table_clocks" ADD COLUMN "submitted_by" integer;--> statement-breakpoint
ALTER TABLE "table_clocks" ADD COLUMN "validated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "table_clocks" ADD COLUMN "validated_by" integer;--> statement-breakpoint
INSERT INTO "table_clocks" ("game_day_id", "round", "table_number") SELECT DISTINCT "game_day_id", "round", "table_number" FROM "table_seats" ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "table_clocks" SET "validated_at" = "game_days"."validated_at", "validated_by" = "game_days"."validated_by" FROM "game_days" WHERE "game_days"."id" = "table_clocks"."game_day_id" AND "game_days"."validated_at" IS NOT NULL;
