ALTER TABLE "access_requests" ADD COLUMN "firebase_uid" text;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "firebase_uid" text;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_firebase_uid_unique" UNIQUE("firebase_uid");