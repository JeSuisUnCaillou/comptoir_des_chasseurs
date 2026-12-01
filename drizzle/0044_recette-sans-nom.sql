DROP INDEX IF EXISTS "recipes_shop_name_idx";--> statement-breakpoint
ALTER TABLE "recipes" DROP COLUMN IF EXISTS "name";
