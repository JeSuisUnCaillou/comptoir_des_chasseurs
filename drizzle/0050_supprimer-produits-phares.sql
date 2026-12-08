ALTER TABLE "products" DROP COLUMN IF EXISTS "featured_at";--> statement-breakpoint
-- The featured product a shop chose before featured_at existed: nothing reads it any more.
DELETE FROM "settings" WHERE "key" = 'produit_phare';
