CREATE TABLE "entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"position" bigint GENERATED ALWAYS AS IDENTITY (sequence name "entries_position_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"day" date NOT NULL,
	"meal" text NOT NULL,
	"food_id" uuid,
	"name" text NOT NULL,
	"amount" numeric(6, 2) NOT NULL,
	"serving" text,
	"grams" numeric(5, 1) NOT NULL,
	"calories" numeric(12, 6) NOT NULL,
	"protein" numeric(12, 6) NOT NULL,
	"carbs" numeric(12, 6) NOT NULL,
	"fat" numeric(12, 6) NOT NULL,
	"fibre" numeric(12, 6),
	"sugar" numeric(12, 6),
	"saturated_fat" numeric(12, 6),
	"salt" numeric(12, 6)
);
--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entries_user_id_day_index" ON "entries" USING btree ("user_id","day");--> statement-breakpoint
CREATE INDEX "entries_food_id_index" ON "entries" USING btree ("food_id");