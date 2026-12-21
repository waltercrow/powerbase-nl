ALTER TABLE "table_clocks" ADD COLUMN "champion_id" integer;--> statement-breakpoint
ALTER TABLE "table_clocks" ADD COLUMN "ended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "table_seats" ADD COLUMN "out_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "table_seats" ADD COLUMN "ousted_by" integer;