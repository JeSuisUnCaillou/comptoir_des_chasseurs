-- A shop may hold several maps: shop_maps gets its own id, a name and, for
-- the map the app ships (public/cartes/), a builtin key instead of bytes.
-- Replayable: the shared preview database may run it twice.
DO $$ BEGIN
	IF EXISTS (
		SELECT 1 FROM information_schema.key_column_usage
		WHERE table_name = 'shop_maps' AND constraint_name = 'shop_maps_pkey' AND column_name = 'shop_id'
	) THEN
		ALTER TABLE "shop_maps" DROP CONSTRAINT "shop_maps_pkey";
	END IF;
END $$;--> statement-breakpoint
ALTER TABLE "shop_maps" ALTER COLUMN "content_type" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_maps" ALTER COLUMN "data" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_maps" ADD COLUMN IF NOT EXISTS "id" serial NOT NULL;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "shop_maps" ADD CONSTRAINT "shop_maps_pkey" PRIMARY KEY ("id");
EXCEPTION WHEN invalid_table_definition OR duplicate_object THEN NULL;
END $$;--> statement-breakpoint
ALTER TABLE "shop_maps" ADD COLUMN IF NOT EXISTS "name" text DEFAULT 'Carte' NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_maps" ADD COLUMN IF NOT EXISTS "builtin" text;--> statement-breakpoint
ALTER TABLE "shop_maps" ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "shop_maps" ADD CONSTRAINT "shop_maps_has_image" CHECK ("shop_maps"."builtin" is not null or "shop_maps"."data" is not null);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "shop_maps_shop_idx" ON "shop_maps" USING btree ("shop_id");--> statement-breakpoint
-- Every shop gets the map of the game's world the app ships, unless it has it.
INSERT INTO "shop_maps" ("shop_id", "name", "builtin", "width", "height", "created_at")
SELECT s."id", 'Bordeciel', 'bordeciel', 3150, 2190, now() - interval '1 second'
FROM "shops" s
WHERE NOT EXISTS (SELECT 1 FROM "shop_maps" m WHERE m."shop_id" = s."id" AND m."builtin" = 'bordeciel');--> statement-breakpoint
-- Points so far sat on the shop's one map: the uploaded one if any, else the shipped one.
ALTER TABLE "map_points" ADD COLUMN IF NOT EXISTS "map_id" integer;--> statement-breakpoint
UPDATE "map_points" p SET "map_id" = (
	SELECT m."id" FROM "shop_maps" m WHERE m."shop_id" = p."shop_id" ORDER BY (m."builtin" IS NULL) DESC, m."id" LIMIT 1
) WHERE p."map_id" IS NULL;--> statement-breakpoint
ALTER TABLE "map_points" ALTER COLUMN "map_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "map_points" ADD CONSTRAINT "map_points_map_id_shop_maps_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."shop_maps"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "map_points_map_idx" ON "map_points" USING btree ("map_id");
