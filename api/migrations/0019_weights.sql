CREATE TABLE "weights" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"kilograms" numeric(4, 1) NOT NULL,
	CONSTRAINT "weights_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "target_weight" numeric(4, 1);--> statement-breakpoint
ALTER TABLE "weights" ADD CONSTRAINT "weights_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;