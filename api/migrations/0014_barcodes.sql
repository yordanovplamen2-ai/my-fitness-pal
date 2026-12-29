ALTER TABLE "foods" ADD COLUMN "barcode" text;--> statement-breakpoint
CREATE INDEX "foods_barcode_index" ON "foods" USING btree ("barcode");--> statement-breakpoint
CREATE UNIQUE INDEX "foods_barcode_for_everyone_index" ON "foods" USING btree ("barcode") WHERE "foods"."is_shared" OR "foods"."owner_id" IS NULL;--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_barcode_digits" CHECK ("foods"."barcode" ~ '^([0-9]{8}|[0-9]{13})$');