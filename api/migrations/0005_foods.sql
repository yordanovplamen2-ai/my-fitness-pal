CREATE EXTENSION IF NOT EXISTS fuzzystrmatch;
--> statement-breakpoint
CREATE TABLE "foods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usda_id" integer,
	"is_generic" boolean DEFAULT false NOT NULL,
	"name" text NOT NULL,
	"other_names" text DEFAULT '' NOT NULL,
	"calories" numeric(7, 3) NOT NULL,
	"protein" numeric(7, 3) NOT NULL,
	"carbs" numeric(7, 3) NOT NULL,
	"fat" numeric(7, 3) NOT NULL,
	"fibre" numeric(7, 3),
	"sugar" numeric(7, 3),
	"saturated_fat" numeric(7, 3),
	"salt" numeric(7, 3),
	"servings" jsonb NOT NULL,
	CONSTRAINT "foods_usda_id_unique" UNIQUE("usda_id")
);