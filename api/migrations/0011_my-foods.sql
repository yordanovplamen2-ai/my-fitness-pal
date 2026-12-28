ALTER TABLE "foods" ADD COLUMN "owner_id" uuid;--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "revision" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "foods_owner_id_index" ON "foods" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_owned_only_by_user" CHECK ("foods"."owner_id" IS NULL OR ("foods"."usda_id" IS NULL AND NOT "foods"."is_generic" AND NOT "foods"."is_from_usda"));