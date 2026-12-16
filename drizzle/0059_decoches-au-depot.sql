CREATE TABLE IF NOT EXISTS "deposit_skips" (
	"member_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	CONSTRAINT "deposit_skips_member_id_product_id_pk" PRIMARY KEY("member_id","product_id")
);
--> statement-breakpoint
ALTER TABLE "deposit_skips" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "deposit_skips" ADD CONSTRAINT "deposit_skips_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "deposit_skips" ADD CONSTRAINT "deposit_skips_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "deposit_skips_product_idx" ON "deposit_skips" USING btree ("product_id");
