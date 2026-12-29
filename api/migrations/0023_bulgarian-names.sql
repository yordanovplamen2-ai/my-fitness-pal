ALTER TABLE "entries" ADD COLUMN "name_bg" text;--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "local_id" text;--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "name_bg" text;--> statement-breakpoint
ALTER TABLE "removed_entries" ADD COLUMN "name_bg" text;--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_local_id_unique" UNIQUE("local_id");--> statement-breakpoint
CREATE OR REPLACE FUNCTION "write_food_words"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	not_letters text := '[^[:alnum:]]+';
	-- A user's food has its name without accents in the other names, and ranks as if it were the name.
	name text := CASE
		WHEN (NEW.owner_id IS NOT NULL OR NEW.is_shared) AND NEW.other_names <> '' THEN NEW.other_names
		ELSE NEW.name
	END;
	-- A copy has one name, so its user can still find it by both names of our food that it corrects.
	other_names text := concat_ws(' ', NEW.other_names, (
		SELECT concat_ws(' ', original.name, original.name_bg, original.other_names)
		FROM foods AS original WHERE original.id = NEW.copy_of AND original.name_bg IS NOT NULL
	));
BEGIN
	DELETE FROM food_words WHERE food_id = NEW.id;
	INSERT INTO food_words (food_id, name_length, in_name, is_main, word)
	WITH names AS (
		SELECT
			language,
			regexp_split_to_array(lower(listed.name), not_letters) AS words,
			cardinality(regexp_split_to_array(split_part(listed.name, ',', 1), not_letters)) AS first_part,
			-- "Milk" in "Milk, whole", and "сок" in "Сок от лайм".
			cardinality(regexp_split_to_array(
				regexp_replace(split_part(listed.name, ',', 1), '\s(без|в|във|за|и|на|от|по|с|със)\s.*$', '', 'i'),
				not_letters
			)) AS main_position
		FROM (VALUES ('first', name), ('bg', NEW.name_bg)) AS listed (language, name)
		WHERE listed.name IS NOT NULL
	),
	lengths AS (
		SELECT *, least(first_part * 100 + cardinality(words), 32767) AS length FROM names
	),
	name_words AS (
		SELECT language, length, main_position, listed.word, position
		FROM lengths CROSS JOIN unnest(words) WITH ORDINALITY AS listed (word, position)
	)
	SELECT
		NEW.id,
		min(length),
		bool_or(in_name),
		bool_or(is_main),
		-- The limit of levenshtein_less_equal is 255.
		left(all_words.word, 100)
	FROM (
		SELECT word, length, true AS in_name, position = main_position AS is_main FROM name_words
		UNION ALL
		-- "icecream" for "ice cream".
		SELECT
			lag(word) OVER (PARTITION BY language ORDER BY position) || word,
			length,
			true,
			position = main_position
		FROM name_words
		UNION ALL
		SELECT
			listed.word,
			(
				SELECT length FROM lengths
				ORDER BY (language = 'bg') = (listed.word ~ '[а-я]') DESC, language DESC
				LIMIT 1
			),
			false,
			false
		FROM regexp_split_to_table(lower(other_names), not_letters) AS listed (word)
	) AS all_words
	WHERE all_words.word <> ''
	GROUP BY left(all_words.word, 100);
	-- The copies from before the food got its Bulgarian name.
	IF NEW.name_bg IS NOT NULL THEN
		INSERT INTO food_words (food_id, name_length, in_name, is_main, word)
		SELECT copy.id, own.name_length, false, false, food_words.word
		FROM foods AS copy
		CROSS JOIN LATERAL (
			SELECT min(food_words.name_length) AS name_length FROM food_words WHERE food_id = copy.id
		) AS own
		INNER JOIN food_words ON food_words.food_id = NEW.id
		WHERE copy.copy_of = NEW.id AND own.name_length IS NOT NULL
		ON CONFLICT DO NOTHING;
	END IF;
	RETURN NULL;
END;
$$;--> statement-breakpoint
-- The previous version replaces the name of an entry without the Bulgarian one.
CREATE FUNCTION "clear_old_bulgarian_name"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	NEW.name_bg := NULL;
	RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "entries_clear_old_bulgarian_name" BEFORE UPDATE ON "entries" FOR EACH ROW
WHEN (OLD.name <> NEW.name AND OLD.name_bg = NEW.name_bg) EXECUTE FUNCTION "clear_old_bulgarian_name"();--> statement-breakpoint
CREATE TRIGGER "removed_entries_clear_old_bulgarian_name" BEFORE UPDATE ON "removed_entries" FOR EACH ROW
WHEN (OLD.name <> NEW.name AND OLD.name_bg = NEW.name_bg) EXECUTE FUNCTION "clear_old_bulgarian_name"();--> statement-breakpoint
DROP TRIGGER "foods_update_words" ON "foods";--> statement-breakpoint
-- Writes the words again of the foods for which they change.
CREATE TRIGGER "foods_update_words" AFTER UPDATE ON "foods" FOR EACH ROW EXECUTE FUNCTION "write_food_words"();--> statement-breakpoint
UPDATE "foods" SET "name" = "name"
WHERE split_part("name", ',', 1) ~* '\s(без|в|във|за|и|на|от|по|с|със)\s';--> statement-breakpoint
DROP TRIGGER "foods_update_words" ON "foods";--> statement-breakpoint
CREATE TRIGGER "foods_update_words" AFTER UPDATE OF "name", "name_bg", "other_names", "owner_id", "is_shared" ON "foods" FOR EACH ROW
WHEN ((OLD.name, OLD.name_bg, OLD.other_names, OLD.owner_id, OLD.is_shared) IS DISTINCT FROM (NEW.name, NEW.name_bg, NEW.other_names, NEW.owner_id, NEW.is_shared))
EXECUTE FUNCTION "write_food_words"();