CREATE TABLE "removed_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"position" bigint NOT NULL,
	"day" date NOT NULL,
	"meal" text NOT NULL,
	"food_id" uuid,
	"name" text NOT NULL,
	"amount" numeric(6, 2) NOT NULL,
	"serving" text,
	"grams" numeric(5, 1) NOT NULL,
	"servings" jsonb,
	"calories" numeric(12, 6) NOT NULL,
	"protein" numeric(12, 6) NOT NULL,
	"carbs" numeric(12, 6) NOT NULL,
	"fat" numeric(12, 6) NOT NULL,
	"fibre" numeric(12, 6),
	"sugar" numeric(12, 6),
	"saturated_fat" numeric(12, 6),
	"salt" numeric(12, 6),
	CONSTRAINT "removed_entries_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "servings" jsonb;--> statement-breakpoint
ALTER TABLE "removed_entries" ADD CONSTRAINT "removed_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "removed_entries" ADD CONSTRAINT "removed_entries_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "removed_entries_food_id_index" ON "removed_entries" USING btree ("food_id");--> statement-breakpoint
UPDATE "entries" SET "servings" = "foods"."servings" FROM "foods" WHERE "foods"."id" = "entries"."food_id";