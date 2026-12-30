-- Replayable: the shared preview database may already have run it under another number.
CREATE TABLE IF NOT EXISTS "map_point_creatures" (
	"point_id" integer NOT NULL,
	"creature_id" integer NOT NULL,
	"quantity" integer,
	CONSTRAINT "map_point_creatures_point_id_creature_id_pk" PRIMARY KEY("point_id","creature_id"),
	CONSTRAINT "map_point_creatures_quantity_range" CHECK ("map_point_creatures"."quantity" is null or "map_point_creatures"."quantity" between 1 and 999),
	CONSTRAINT "map_point_creatures_point_id_map_points_id_fk" FOREIGN KEY ("point_id") REFERENCES "public"."map_points"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "map_point_creatures_creature_id_map_creatures_id_fk" FOREIGN KEY ("creature_id") REFERENCES "public"."map_creatures"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
ALTER TABLE "map_point_creatures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "map_point_creatures_creature_idx" ON "map_point_creatures" USING btree ("creature_id");
