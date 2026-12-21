CREATE TABLE "deck_change_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"result_id" integer NOT NULL,
	"player_id" integer NOT NULL,
	"from_version_id" integer,
	"to_version_id" integer NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "deck_change_requests" ADD CONSTRAINT "deck_change_requests_result_id_results_id_fk" FOREIGN KEY ("result_id") REFERENCES "public"."results"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_change_requests" ADD CONSTRAINT "deck_change_requests_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_change_requests" ADD CONSTRAINT "deck_change_requests_from_version_id_deck_versions_id_fk" FOREIGN KEY ("from_version_id") REFERENCES "public"."deck_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_change_requests" ADD CONSTRAINT "deck_change_requests_to_version_id_deck_versions_id_fk" FOREIGN KEY ("to_version_id") REFERENCES "public"."deck_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deck_change_requests_status_idx" ON "deck_change_requests" USING btree ("status");