import { isSameName, readName, readQueryWords } from '@calorie-tracker/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/database';
import { foods, foodWords } from '../db/schema';
import { isSearchedBy } from './foods';
import { isLoggedBy } from './logged-foods';
import { isFromOthers } from './visible-foods';

/**
 * Finds out which texts are names of foods, so that "mac and cheese" is not read as two foods and
 * "3 bean salad" not as an amount.
 *
 * - A name has the same words, or is the part before the first comma, or one of the other names.
 * - Names from other users and Open Food Facts don't count unless the user logged the food, because
 *   anybody could then change how everyone's descriptions are read.
 *
 * @param db - The database.
 * @param userId - The user, who can also have foods of their own.
 * @param texts - The texts.
 * @returns The ones that are names.
 */
export async function findKnownNames(
  db: Database,
  userId: string,
  texts: readonly string[],
): Promise<ReadonlySet<string>> {
  const wanted = texts.flatMap((text, index) => {
    const words = readQueryWords(text);
    // The name can also have words that don't count, and an empty one after its last mark.
    const longest = text.split(/\s+/).length + 1;
    return words.map((word) => ({ index, longest, words: words.length, word }));
  });
  if (wanted.length === 0) {
    return new Set();
  }
  const forms = new Map(wanted.map(({ word }) => [word.text, word.forms]));
  const query = [...forms].map(([text, list]) => ({ text, forms: list }));
  const rows = wanted.map(({ word, ...row }) => ({ ...row, text: word.text }));
  // Finds the few foods with all words through the index. Whether it is their name is checked below.
  const matches = sql`(
    WITH query AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(query)}::jsonb) AS query (text text, forms text[])
      LIMIT ${query.length}
    ),
    wanted AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
        AS wanted (index int, longest int, words int, text text)
      LIMIT ${rows.length}
    ),
    word_matches AS (
      SELECT DISTINCT text, food_id, name_length, in_name
      FROM query CROSS JOIN unnest(forms) AS form
      INNER JOIN ${foodWords} ON word = form
    )
    SELECT index, food_id
    FROM word_matches INNER JOIN wanted USING (text)
    WHERE NOT in_name
      OR name_length / 100 <= longest OR name_length % 100 <= longest
    GROUP BY index, food_id
    HAVING count(DISTINCT text) = max(words)
  ) AS matches`;
  const isTrusted = sql`(NOT ${isFromOthers(userId)} OR ${isLoggedBy(userId)})`;
  const found = await db
    .selectDistinct({
      index: sql<number>`matches.index`,
      name: foods.name,
      nameBg: foods.nameBg,
      otherNames: foods.otherNames,
    })
    .from(foods)
    .innerJoin(matches, eq(foods.id, sql`matches.food_id`))
    .where(and(isSearchedBy(userId), isTrusted));
  const names = texts.map(readName);
  return new Set(
    found
      .filter(({ index, name, nameBg, otherNames }) =>
        [name, nameBg ?? '', ...otherNames.split(',')]
          .flatMap((other) => [other, other.split(',')[0]])
          .some((other) => isSameName(names[index], readName(other))),
      )
      .map(({ index }) => texts[index]),
  );
}
