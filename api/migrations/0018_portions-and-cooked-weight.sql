ALTER TABLE "entries" ADD COLUMN "saved_meal_portions" numeric;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "saved_meal_cooked_grams" numeric(7, 1);--> statement-breakpoint
ALTER TABLE "removed_entries" ADD COLUMN "saved_meal_portions" numeric;--> statement-breakpoint
ALTER TABLE "removed_entries" ADD COLUMN "saved_meal_cooked_grams" numeric(7, 1);--> statement-breakpoint
ALTER TABLE "saved_meals" ADD COLUMN "portions" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_meals" ADD COLUMN "cooked_grams" numeric(7, 1);