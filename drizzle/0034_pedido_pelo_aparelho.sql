ALTER TABLE "access_requests" ALTER COLUMN "email_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "access_requests" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "access_requests" ADD COLUMN "device_hash" text;--> statement-breakpoint
ALTER TABLE "access_requests" ADD COLUMN "match_code" text;--> statement-breakpoint
ALTER TABLE "access_requests" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_device_hash_unique" UNIQUE("device_hash");