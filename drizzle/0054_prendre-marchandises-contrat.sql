ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "contract_id" integer;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stock_movements_contract_idx" ON "stock_movements" USING btree ("contract_id");
