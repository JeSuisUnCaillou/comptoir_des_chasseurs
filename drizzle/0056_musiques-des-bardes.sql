CREATE TABLE IF NOT EXISTS "songs" (
	"id" serial PRIMARY KEY NOT NULL,
	"bard_id" integer NOT NULL,
	"title" text NOT NULL,
	"artist" text NOT NULL,
	"path" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "songs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "songs" ADD CONSTRAINT "songs_bard_id_bards_id_fk" FOREIGN KEY ("bard_id") REFERENCES "public"."bards"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "songs_path_idx" ON "songs" USING btree ("path");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "songs_bard_idx" ON "songs" USING btree ("bard_id");--> statement-breakpoint
-- A first version of this migration, played on the previews' database, had this column.
ALTER TABLE "songs" DROP COLUMN IF EXISTS "content_type";