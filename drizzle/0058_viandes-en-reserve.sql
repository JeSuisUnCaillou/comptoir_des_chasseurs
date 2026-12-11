ALTER TABLE "product_categories" ADD COLUMN IF NOT EXISTS "meat" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- The comptoir's meats are counted apart on its Marchandises page (Caillou,
-- 2026-12-11): its category of meats, « Viandes et venaison » unless renamed.
UPDATE "product_categories" c SET "meat" = true
FROM "shops" s
WHERE c."shop_id" = s."id" AND s."slug" = 'le-comptoir-des-chasseurs' AND c."name" ILIKE 'viande%';
