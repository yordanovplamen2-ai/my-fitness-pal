CREATE TABLE "food_words" (
	"food_id" uuid NOT NULL,
	"name_length" smallint NOT NULL,
	"in_name" boolean NOT NULL,
	"is_main" boolean NOT NULL,
	"word" text COLLATE "C" NOT NULL,
	CONSTRAINT "food_words_food_id_word_pk" PRIMARY KEY("food_id","word")
);
--> statement-breakpoint
ALTER TABLE "food_words" ADD CONSTRAINT "food_words_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_words_word_index" ON "food_words" USING btree ("word");--> statement-breakpoint
CREATE FUNCTION "write_food_words"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	-- A user's food has its name without accents in the other names, and ranks as if it were the name.
	name text := CASE
		WHEN (NEW.owner_id IS NOT NULL OR NEW.is_shared) AND NEW.other_names <> '' THEN NEW.other_names
		ELSE NEW.name
	END;
	name_words text[] := regexp_split_to_array(lower(name), '[^[:alnum:]]+');
	-- "Milk" in "Milk, whole".
	main_words text[] := regexp_split_to_array(lower(split_part(name, ',', 1)), '[^[:alnum:]]+');
	other_words text[] := regexp_split_to_array(lower(NEW.other_names), '[^[:alnum:]]+');
BEGIN
	DELETE FROM food_words WHERE food_id = NEW.id;
	INSERT INTO food_words (food_id, name_length, in_name, is_main, word)
	SELECT
		NEW.id,
		least(cardinality(main_words) * 100 + cardinality(name_words), 32767),
		bool_or(position <= cardinality(name_words)),
		bool_or(position = cardinality(main_words)),
		-- The limit of levenshtein_less_equal is 255.
		left(words.word, 100)
	FROM (
		SELECT listed.word, position
		FROM unnest(name_words || other_words) WITH ORDINALITY AS listed (word, position)
		UNION ALL
		-- "icecream" for "ice cream".
		SELECT lag(listed.word) OVER (ORDER BY position) || listed.word, position
		FROM unnest(name_words) WITH ORDINALITY AS listed (word, position)
	) AS words
	WHERE words.word <> ''
	GROUP BY left(words.word, 100);
	RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "foods_insert_words" AFTER INSERT ON "foods" FOR EACH ROW EXECUTE FUNCTION "write_food_words"();--> statement-breakpoint
-- Writes the words of the foods that are there already.
CREATE TRIGGER "foods_update_words" AFTER UPDATE ON "foods" FOR EACH ROW EXECUTE FUNCTION "write_food_words"();--> statement-breakpoint
UPDATE "foods" SET "name" = "name";--> statement-breakpoint
DROP TRIGGER "foods_update_words" ON "foods";--> statement-breakpoint
CREATE TRIGGER "foods_update_words" AFTER UPDATE OF "name", "other_names", "owner_id", "is_shared" ON "foods" FOR EACH ROW
WHEN ((OLD.name, OLD.other_names, OLD.owner_id, OLD.is_shared) IS DISTINCT FROM (NEW.name, NEW.other_names, NEW.owner_id, NEW.is_shared))
EXECUTE FUNCTION "write_food_words"();--> statement-breakpoint
ANALYZE "food_words";