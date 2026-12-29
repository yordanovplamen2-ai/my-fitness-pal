DROP INDEX "foods_for_everyone_index";--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "is_shared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "copy_of" uuid;--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_copy_of_foods_id_fk" FOREIGN KEY ("copy_of") REFERENCES "public"."foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "foods_copy_of_index" ON "foods" USING btree ("copy_of");--> statement-breakpoint
CREATE INDEX "foods_for_everyone_index" ON "foods" USING btree ("id") WHERE "foods"."is_generic" OR "foods"."is_from_usda" OR "foods"."is_shared";--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_shared_only_from_user" CHECK (NOT "foods"."is_shared" OR ("foods"."copy_of" IS NULL AND "foods"."usda_id" IS NULL AND NOT "foods"."is_generic" AND NOT "foods"."is_from_usda"));--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_copy_has_owner" CHECK ("foods"."copy_of" IS NULL OR "foods"."owner_id" IS NOT NULL);