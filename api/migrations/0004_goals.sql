CREATE TABLE "goals" (
	"user_id" uuid NOT NULL,
	"starts_on" date NOT NULL,
	"calories" integer NOT NULL,
	"protein" numeric(5, 1) NOT NULL,
	"carbs" numeric(5, 1) NOT NULL,
	"fat" numeric(5, 1) NOT NULL,
	CONSTRAINT "goals_user_id_starts_on_pk" PRIMARY KEY("user_id","starts_on")
);
--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;