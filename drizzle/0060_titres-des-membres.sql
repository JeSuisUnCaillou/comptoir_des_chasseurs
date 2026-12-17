CREATE TABLE IF NOT EXISTS "member_titles" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer NOT NULL,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "member_titles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shop_members" ADD COLUMN IF NOT EXISTS "title_id" integer;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "member_titles" ADD CONSTRAINT "member_titles_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "member_titles_shop_name_idx" ON "member_titles" USING btree ("shop_id","name");--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "shop_members" ADD CONSTRAINT "shop_members_title_id_member_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."member_titles"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
