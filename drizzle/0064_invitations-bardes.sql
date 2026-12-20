CREATE TABLE IF NOT EXISTS "bard_invitations" (
	"id" serial PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"name" text,
	"created_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone,
	"used_by" integer
);
--> statement-breakpoint
ALTER TABLE "bard_invitations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bards" ADD COLUMN IF NOT EXISTS "can_send" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "bard_invitations" ADD CONSTRAINT "bard_invitations_created_by_members_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "bard_invitations" ADD CONSTRAINT "bard_invitations_used_by_bards_id_fk" FOREIGN KEY ("used_by") REFERENCES "public"."bards"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "bard_invitations_token_idx" ON "bard_invitations" USING btree ("token");--> statement-breakpoint
-- The bards who sent songs before sending needed an invitation keep sending.
UPDATE "bards" SET "can_send" = true WHERE EXISTS (SELECT 1 FROM "songs" WHERE "songs"."bard_id" = "bards"."id");
