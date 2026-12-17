ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "regularization" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- The regularizations already written, known by their reason (« Régularisation du stock », the default of Régulariser le stock).
UPDATE "stock_movements" SET "regularization" = true
WHERE "transaction_id" IS NULL AND "fabrication_id" IS NULL AND "contract_id" IS NULL
  AND "reason" ILIKE 'régularisation%' AND NOT "regularization";
