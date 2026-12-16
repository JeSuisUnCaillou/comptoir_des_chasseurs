CREATE TABLE IF NOT EXISTS "contract_line_alternatives" (
	"id" serial PRIMARY KEY NOT NULL,
	"line_id" integer NOT NULL,
	"product_id" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contract_line_alternatives" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "contract_line_alternatives" DROP CONSTRAINT IF EXISTS "contract_line_alternatives_line_id_contract_lines_id_fk";--> statement-breakpoint
ALTER TABLE "contract_line_alternatives" ADD CONSTRAINT "contract_line_alternatives_line_id_contract_lines_id_fk" FOREIGN KEY ("line_id") REFERENCES "public"."contract_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_line_alternatives" DROP CONSTRAINT IF EXISTS "contract_line_alternatives_product_id_products_id_fk";--> statement-breakpoint
ALTER TABLE "contract_line_alternatives" ADD CONSTRAINT "contract_line_alternatives_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "contract_line_alternatives_line_product_idx" ON "contract_line_alternatives" USING btree ("line_id","product_id");
