CREATE TABLE IF NOT EXISTS "map_creatures" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer NOT NULL,
	"name" text NOT NULL,
	"emoji" text NOT NULL,
	"group" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "map_creatures_group_known" CHECK ("map_creatures"."group" in ('Animaux', 'Monstres', 'Morts-vivants'))
);
--> statement-breakpoint
ALTER TABLE "map_points" ADD COLUMN IF NOT EXISTS "creature_id" integer;--> statement-breakpoint
ALTER TABLE "map_points" ADD COLUMN IF NOT EXISTS "quantity" integer;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "map_creatures" ADD CONSTRAINT "map_creatures_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "map_creatures_shop_name_idx" ON "map_creatures" USING btree ("shop_id",lower("name"));--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "map_points" ADD CONSTRAINT "map_points_creature_id_map_creatures_id_fk" FOREIGN KEY ("creature_id") REFERENCES "public"."map_creatures"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "map_points_creature_idx" ON "map_points" USING btree ("creature_id");--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "map_points" ADD CONSTRAINT "map_points_quantity_range" CHECK ("map_points"."quantity" is null or "map_points"."quantity" between 1 and 999);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
-- Every shop starts with the list the app had (lib/creatures.ts, DEFAULT_CREATURES);
-- the points move from the creature's key to the shop's creature of that name.
CREATE TEMPORARY TABLE "default_creatures" ("key" text, "name" text, "emoji" text, "group" text) ON COMMIT DROP;--> statement-breakpoint
INSERT INTO "default_creatures" VALUES
    ('cervides', 'Cervidés', '🦌', 'Animaux'),
    ('chevre', 'Chèvre', '🐐', 'Animaux'),
    ('lievre', 'Lièvre', '🐇', 'Animaux'),
    ('renard', 'Renard', '🦊', 'Animaux'),
    ('renard-des-neiges', 'Renard des neiges', '🦊', 'Animaux'),
    ('loup', 'Loup', '🐺', 'Animaux'),
    ('loup-des-glaces', 'Loup des glaces', '🐺', 'Animaux'),
    ('ours', 'Ours', '🐻', 'Animaux'),
    ('ours-des-cavernes', 'Ours des cavernes', '🐻', 'Animaux'),
    ('ours-des-neiges', 'Ours des neiges', '🐻‍❄️', 'Animaux'),
    ('smilodon', 'Smilodon', '🐅', 'Animaux'),
    ('smilodon-des-neiges', 'Smilodon des neiges', '🐅', 'Animaux'),
    ('smilodon-des-vallees', 'Smilodon des vallées', '🐅', 'Animaux'),
    ('horqueur', 'Horqueur', '🦭', 'Animaux'),
    ('mammouth', 'Mammouth', '🦣', 'Animaux'),
    ('ragnard', 'Ragnard', '🐀', 'Animaux'),
    ('vasard', 'Vasard', '🦀', 'Animaux'),
    ('poisson', 'Poisson carnassier', '🐟', 'Animaux'),
    ('araignee', 'Araignée géante', '🕷️', 'Monstres'),
    ('chaurus', 'Chaurus', '🪲', 'Monstres'),
    ('troll', 'Troll', '👹', 'Monstres'),
    ('troll-des-glaces', 'Troll des glaces', '👹', 'Monstres'),
    ('spriggan', 'Spriggan', '🌿', 'Monstres'),
    ('riekling', 'Riekling', '👺', 'Monstres'),
    ('falmer', 'Falmer', '👁️', 'Monstres'),
    ('draugr', 'Draugr', '🧟', 'Morts-vivants'),
    ('squelette', 'Squelette', '💀', 'Morts-vivants');--> statement-breakpoint
INSERT INTO "map_creatures" ("shop_id", "name", "emoji", "group")
SELECT s.id, d.name, d.emoji, d.group FROM "shops" s CROSS JOIN "default_creatures" d
WHERE NOT EXISTS (SELECT 1 FROM "map_creatures" c WHERE c.shop_id = s.id)
ON CONFLICT DO NOTHING;--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'map_points' AND column_name = 'creature') THEN
    UPDATE "map_points" p SET "creature_id" = c.id
    FROM "default_creatures" d, "map_creatures" c
    WHERE p.creature = d.key AND c.shop_id = p.shop_id AND c.name = d.name AND p.creature_id IS NULL;
  END IF;
END $$;
