CREATE TABLE IF NOT EXISTS "stock_target_products" (
	"id" serial PRIMARY KEY NOT NULL,
	"target_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stock_target_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "stock_targets" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "stock_targets_quantity_positive" CHECK ("stock_targets"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "stock_targets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "stock_target_products" ADD CONSTRAINT "stock_target_products_target_id_stock_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."stock_targets"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "stock_target_products" ADD CONSTRAINT "stock_target_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "stock_targets" ADD CONSTRAINT "stock_targets_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "stock_target_products_target_product_idx" ON "stock_target_products" USING btree ("target_id","product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stock_targets_shop_idx" ON "stock_targets" USING btree ("shop_id");
