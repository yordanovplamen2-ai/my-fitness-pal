ALTER TABLE "foods" ADD COLUMN "is_from_usda" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "usda_lookups" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "usda_lookups_since" timestamp with time zone;