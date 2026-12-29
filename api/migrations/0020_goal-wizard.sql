CREATE TABLE "profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"answered_on" date NOT NULL,
	"sex" text NOT NULL,
	"age" smallint NOT NULL,
	"height" numeric(4, 1) NOT NULL,
	"activity" text NOT NULL,
	"aim" text NOT NULL,
	"pace" smallint
);
--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "calculation_weight" numeric(4, 1);--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;