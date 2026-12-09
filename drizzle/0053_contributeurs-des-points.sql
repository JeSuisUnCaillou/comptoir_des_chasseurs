CREATE TABLE IF NOT EXISTS "map_point_contributions" (
	"point_id" integer NOT NULL,
	"member_id" integer NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "map_point_contributions_point_id_member_id_pk" PRIMARY KEY("point_id","member_id")
);
--> statement-breakpoint
ALTER TABLE "map_point_contributions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "map_point_contributions" ADD CONSTRAINT "map_point_contributions_point_id_map_points_id_fk" FOREIGN KEY ("point_id") REFERENCES "public"."map_points"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "map_point_contributions" ADD CONSTRAINT "map_point_contributions_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
