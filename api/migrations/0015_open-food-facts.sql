CREATE TABLE "product_lookups" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "product_lookups_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"barcode" text NOT NULL,
	"looked_up_at" timestamp with time zone NOT NULL,
	"is_unknown" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
DROP INDEX "foods_for_everyone_index";--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "is_from_open_food_facts" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "product_lookups" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "product_lookups_since" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "product_lookups_looked_up_at_index" ON "product_lookups" USING btree ("looked_up_at");--> statement-breakpoint
CREATE INDEX "foods_for_everyone_index" ON "foods" USING btree ("id") WHERE "foods"."is_generic" OR "foods"."is_from_usda" OR "foods"."is_shared" OR ("foods"."is_from_open_food_facts" AND "foods"."owner_id" IS NULL);--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_open_food_facts_is_product" CHECK (NOT "foods"."is_from_open_food_facts" OR ("foods"."barcode" IS NOT NULL AND "foods"."usda_id" IS NULL AND NOT "foods"."is_generic" AND NOT "foods"."is_from_usda"));