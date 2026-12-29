CREATE TABLE "saved_meals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"revision" text NOT NULL,
	"name" text NOT NULL,
	"foods" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "saved_meal_id" uuid;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "saved_meal_foods" jsonb;--> statement-breakpoint
ALTER TABLE "removed_entries" ADD COLUMN "saved_meal_id" uuid;--> statement-breakpoint
ALTER TABLE "removed_entries" ADD COLUMN "saved_meal_foods" jsonb;--> statement-breakpoint
ALTER TABLE "saved_meals" ADD CONSTRAINT "saved_meals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "saved_meals_user_id_index" ON "saved_meals" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_saved_meal_id_saved_meals_id_fk" FOREIGN KEY ("saved_meal_id") REFERENCES "public"."saved_meals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "removed_entries" ADD CONSTRAINT "removed_entries_saved_meal_id_saved_meals_id_fk" FOREIGN KEY ("saved_meal_id") REFERENCES "public"."saved_meals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entries_saved_meal_id_index" ON "entries" USING btree ("saved_meal_id");--> statement-breakpoint
CREATE INDEX "removed_entries_saved_meal_id_index" ON "removed_entries" USING btree ("saved_meal_id");