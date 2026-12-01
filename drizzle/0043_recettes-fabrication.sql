CREATE TABLE "fabrication_products" (
	"fabrication_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "fabrication_products_fabrication_id_product_id_pk" PRIMARY KEY("fabrication_id","product_id"),
	CONSTRAINT "fabrication_products_quantity_positive" CHECK ("fabrication_products"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "fabrication_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "fabrications" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer NOT NULL,
	"recipe_id" integer,
	"name" text NOT NULL,
	"times" integer NOT NULL,
	"member_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"finished_by" integer,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" integer,
	CONSTRAINT "fabrications_times_positive" CHECK ("fabrications"."times" > 0)
);
--> statement-breakpoint
ALTER TABLE "fabrications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recipe_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"recipe_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	"output" boolean NOT NULL,
	CONSTRAINT "recipe_lines_quantity_positive" CHECK ("recipe_lines"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "recipe_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer NOT NULL,
	"name" text NOT NULL,
	"member_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recipes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD COLUMN "fabrication_id" integer;--> statement-breakpoint
ALTER TABLE "fabrication_products" ADD CONSTRAINT "fabrication_products_fabrication_id_fabrications_id_fk" FOREIGN KEY ("fabrication_id") REFERENCES "public"."fabrications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fabrication_products" ADD CONSTRAINT "fabrication_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fabrications" ADD CONSTRAINT "fabrications_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fabrications" ADD CONSTRAINT "fabrications_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fabrications" ADD CONSTRAINT "fabrications_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fabrications" ADD CONSTRAINT "fabrications_finished_by_members_id_fk" FOREIGN KEY ("finished_by") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fabrications" ADD CONSTRAINT "fabrications_cancelled_by_members_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fabrications_shop_idx" ON "fabrications" USING btree ("shop_id","finished_at");--> statement-breakpoint
CREATE UNIQUE INDEX "recipe_lines_recipe_product_idx" ON "recipe_lines" USING btree ("recipe_id","output","product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "recipes_shop_name_idx" ON "recipes" USING btree ("shop_id",lower("name"));--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_fabrication_id_fabrications_id_fk" FOREIGN KEY ("fabrication_id") REFERENCES "public"."fabrications"("id") ON DELETE no action ON UPDATE no action;