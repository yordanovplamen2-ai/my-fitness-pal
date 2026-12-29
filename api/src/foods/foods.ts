import {
  type FindBarcodeRequest,
  type FindBarcodeResponse,
  type FoundFood,
  isFromVolunteers,
  MAX_FOOD_QUERY_LENGTH,
  type SearchFoodsRequest,
  type SearchFoodsResponse,
  type SearchMoreFoodsResponse,
  type UsdaFood,
} from '@calorie-tracker/shared';
import { and, eq, inArray, not, type SQL, sql } from 'drizzle-orm';
import { type Context, Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { foods } from '../db/schema';
import { readBarcode } from '../read-request';
import { hasEveryWord, type QueryWord, readQueryWords } from './query-words';
import { searchUsda, type Usda } from './usda';
import type { UsdaFoodDetails } from './read-usda-food';
import { lookUpProduct } from './look-up-product';
import type { OpenFoodFacts } from './open-food-facts';
import { exportOpenFoodFactsProducts } from './open-food-facts-list';
import { countUsdaLookup } from './save-usda-food';
import { isCorrectedBy, isForEveryone, isFromOthers, isVisibleTo } from './visible-foods';

const MAX_RESULTS = 25;
/** Apart from the others, so that these never push out our own foods. */
const MAX_RESULTS_FROM_OTHERS = 10;

/** What the app shows of a food. */
export const shownColumns = {
  name: foods.name,
  calories: foods.calories,
  protein: foods.protein,
  carbs: foods.carbs,
  fat: foods.fat,
  fibre: foods.fibre,
  sugar: foods.sugar,
  saturatedFat: foods.saturatedFat,
  salt: foods.salt,
  servings: foods.servings,
};

/** What the app gets of a food that a user found. */
function foundColumns(userId: string) {
  return {
    id: foods.id,
    ...shownColumns,
    barcode: foods.barcode,
    fromOpenFoodFacts: foods.isFromOpenFoodFacts,
    addedBy: sql<FoundFood['addedBy']>`CASE
      WHEN ${foods.ownerId} = ${userId} THEN 'me'
      WHEN ${foods.isShared} THEN 'other'
    END`,
  };
}

/**
 * Builds the endpoints for foods. They need a session and consent.
 *
 * @param db - The database.
 * @param usda - USDA, or `undefined` without a key.
 * @param openFoodFacts - Open Food Facts, or `undefined` when it is not available.
 * @returns The endpoints, relative to `/api`.
 */
export function createFoodsRoutes(
  db: Database,
  usda: Usda | undefined,
  openFoodFacts: OpenFoodFacts | undefined,
) {
  const app = new Hono<UserEnv>();

  app.post('/foods/search', async (c) => {
    return c.json<SearchFoodsResponse>({
      foods: await searchFoods(db, c.var.user.id, await readWords(c)),
    });
  });

  app.post('/foods/find-barcode', async (c) => {
    const body = await c.req.json<Partial<FindBarcodeRequest> | null>().catch(() => null);
    const [userId, barcode] = [c.var.user.id, readBarcode(body?.barcode)];
    const known = await findByBarcode(db, userId, barcode);
    if (known) {
      return c.json<FindBarcodeResponse>({ food: known, incomplete: null, lookupFailed: false });
    }
    const result = await lookUpProduct(db, openFoodFacts, userId, barcode);
    return c.json<FindBarcodeResponse>({
      food: result.state === 'saved' ? await findByBarcode(db, userId, barcode) : null,
      incomplete: result.state === 'incomplete' ? result.incomplete : null,
      lookupFailed: result.state === 'failed',
    });
  });

  app.get('/foods/open-food-facts', async (c) => {
    c.header('Content-Type', 'application/json');
    c.header('Content-Disposition', 'attachment; filename="open-food-facts-products.json"');
    return c.body(await exportOpenFoodFactsProducts(db));
  });

  app.post('/foods/search-more', async (c) => {
    const words = await readWords(c);
    if (words.length === 0) {
      return c.json<SearchMoreFoodsResponse>({ foods: [] });
    }
    const found = await searchUsda(await countUsdaLookup(db, usda, c.var.user.id), words);
    return c.json<SearchMoreFoodsResponse>({
      foods: await preferOwn(db, c.var.user.id, words, found),
    });
  });

  return app;
}

/** Finds the product with a barcode in our database. The user's own comes first, and a corrected copy before all. */
async function findByBarcode(
  db: Database,
  userId: string,
  barcode: string,
): Promise<FoundFood | null> {
  const [food] = await db
    .select(foundColumns(userId))
    .from(foods)
    .where(and(eq(foods.barcode, barcode), isVisibleTo(userId)))
    .orderBy(
      sql`${foods.ownerId} IS NOT DISTINCT FROM ${userId} DESC`,
      sql`${foods.copyOf} IS NULL`,
      foods.id,
    )
    .limit(1);
  return food ?? null;
}

async function readWords(c: Context): Promise<QueryWord[]> {
  const body = await c.req.json<Partial<SearchFoodsRequest> | null>().catch(() => null);
  const query: unknown = body?.query;
  if (typeof query !== 'string' || query.length > MAX_FOOD_QUERY_LENGTH) {
    throw new HTTPException(400, {
      message: `The query must be a text of at most ${MAX_FOOD_QUERY_LENGTH} characters`,
    });
  }
  return readQueryWords(query);
}

/**
 * Replaces the foods from USDA that our database has, because those are logged as they are here.
 * They come first, because USDA can also have the same food under another ID.
 *
 * It leaves out foods that the user has a corrected copy of, and new foods that our search would not
 * find with the same words once they are saved.
 */
async function preferOwn(
  db: Database,
  userId: string,
  words: readonly QueryWord[],
  found: readonly UsdaFoodDetails[],
): Promise<UsdaFood[]> {
  const usdaIds = found.map(({ usdaId }) => usdaId);
  const own = await db
    .select({ usdaId: foods.usdaId, isCorrected: isCorrectedBy(userId), food: shownColumns })
    .from(foods)
    .where(and(inArray(foods.usdaId, usdaIds), isForEveryone));
  const shown = found.flatMap(({ usdaId }) => {
    const known = own.find((other) => other.usdaId === usdaId);
    return known && !known.isCorrected ? { ...known.food, usdaId } : [];
  });
  const others = found
    .filter(({ usdaId }) => !own.some((known) => known.usdaId === usdaId))
    .flatMap(({ otherNames, ...food }) =>
      hasEveryWord(`${food.name} ${otherNames}`, words) ? food : [],
    );
  return [...shown, ...others];
}

/**
 * Finds foods that have every word in their name or other names.
 *
 * A word matches in singular and plural, as the start of a longer one, or as two words without the
 * space. Typos are only considered when nothing matches without them. A match from another user or
 * from Open Food Facts does not count for this, because its name can have a typo itself.
 *
 * @param db - The database.
 * @param userId - The user who searches, and finds their own foods as well as everyone's.
 * @param words - The words of the search.
 * @returns The best matches first, or none without words.
 */
async function searchFoods(
  db: Database,
  userId: string,
  words: readonly QueryWord[],
): Promise<FoundFood[]> {
  if (words.length === 0) {
    return [];
  }
  const visible = and(isVisibleTo(userId), not(isCorrectedBy(userId))) as SQL;
  const found = await findFoods(db, userId, words, { allowTypos: false, among: visible });
  if (found.some((food) => !isFromVolunteers(food))) {
    return found;
  }
  const among = found.length > 0 ? (and(visible, not(isFromOthers(userId))) as SQL) : visible;
  return [...found, ...(await findFoods(db, userId, words, { allowTypos: true, among }))];
}

/**
 * Finds the foods for one of the two steps of a search.
 *
 * The order is by how exact the worst match is, then foods from other users and Open Food Facts come
 * last, then by how exact all matches are, then foods with every word in the name, then foods that
 * are what was typed ("White rice" for "rice", not "Rice pudding"), then shorter names.
 *
 * @param db - The database.
 * @param userId - The user who searches.
 * @param words - The words of the search, at least one.
 * @param options - `allowTypos` also finds foods that only match with a typo, and `among` limits the
 *   foods.
 * @returns The best matches first.
 */
function findFoods(
  db: Database,
  userId: string,
  words: readonly QueryWord[],
  { allowTypos, among }: { allowTypos: boolean; among: SQL },
): Promise<FoundFood[]> {
  // 0 is the word itself, 1 the start of a longer word, and the rest are typos.
  const typoCost = sql`
    WHEN word = ANY (swapped) THEN 3
    WHEN typos > 0 AND distance <= typos THEN 2 + distance
    WHEN length(text) > 4 AND start_distance <= typos THEN 5 + start_distance`;
  const distances = sql`
    CROSS JOIN LATERAL (
      SELECT
        (SELECT min(levenshtein_less_equal(word, form, typos)) FROM unnest(forms) AS form)
          AS distance,
        least(
          levenshtein_less_equal(left(word, length(text)), text, typos),
          levenshtein_less_equal(left(word, length(text) + 1), text, typos)
        ) AS start_distance
    ) AS distances`;
  // A user's food has its name without accents in the other names, and ranks as if it were the name.
  const name = sql`CASE
    WHEN (${foods.ownerId} IS NOT NULL OR ${foods.isShared}) AND ${foods.otherNames} <> ''
      THEN ${foods.otherNames}
    ELSE ${foods.name}
  END`;
  const matches = sql`(
    WITH query AS (
      SELECT *
      FROM jsonb_to_recordset(${JSON.stringify(words)}::jsonb)
        AS query (text text, forms text[], swapped text[], typos int)
      -- PostgreSQL would expect 100 words and compile the query first, which takes much longer.
      LIMIT ${words.length}
    ),
    word_matches AS (
      SELECT DISTINCT ON (food_id, text)
        food_id, food_name, is_from_others, text, cost, in_name, is_main, name_length
      FROM (
        SELECT
          ${foods.id} AS food_id,
          ${foods.name} AS food_name,
          ${isFromOthers(userId)} AS is_from_others,
          text,
          CASE
            WHEN word = ANY (forms) THEN 0
            WHEN starts_with(word, text) THEN 1
            ${allowTypos ? typoCost : sql``}
          END AS cost,
          position <= cardinality(name_words) AS in_name,
          position = cardinality(main_words) AS is_main,
          cardinality(main_words) * 100 + cardinality(name_words) AS name_length
        FROM ${foods}
        CROSS JOIN LATERAL (
          SELECT
            regexp_split_to_array(lower(${name}), '[^[:alnum:]]+') AS name_words,
            -- "Milk" in "Milk, whole".
            regexp_split_to_array(lower(split_part(${name}, ',', 1)), '[^[:alnum:]]+')
              AS main_words,
            regexp_split_to_array(lower(${foods.otherNames}), '[^[:alnum:]]+') AS other_words
        ) AS split
        CROSS JOIN LATERAL (
          -- The limit of levenshtein_less_equal is 255.
          SELECT left(word, 100) AS word, position
          FROM (
            SELECT word, position
            FROM unnest(name_words || other_words) WITH ORDINALITY AS words (word, position)
            UNION ALL
            -- "icecream" for "ice cream".
            SELECT lag(word) OVER (ORDER BY position) || word, position
            FROM unnest(name_words) WITH ORDINALITY AS words (word, position)
          ) AS words
          WHERE word <> ''
        ) AS food_words
        CROSS JOIN query
        ${allowTypos ? distances : sql``}
        WHERE ${among}
      ) AS costs
      WHERE cost IS NOT NULL
      ORDER BY food_id, text, cost, in_name DESC, is_main DESC
    ),
    ranked AS (
      SELECT
        food_id,
        food_name,
        is_from_others,
        ARRAY[
          max(cost),
          is_from_others::int,
          sum(cost),
          (NOT bool_and(in_name))::int,
          (NOT bool_or(is_main))::int,
          min(name_length)
        ] AS rank
      FROM word_matches
      GROUP BY food_id, food_name, is_from_others
      HAVING count(*) = ${words.length}
    )
    SELECT
      *,
      row_number() OVER (PARTITION BY is_from_others ORDER BY rank, food_name, food_id) AS place
    FROM ranked
  ) AS matches`;
  return db
    .select(foundColumns(userId))
    .from(foods)
    .innerJoin(matches, eq(foods.id, sql`matches.food_id`))
    .where(
      sql`matches.place <= CASE
        WHEN matches.is_from_others THEN ${MAX_RESULTS_FROM_OTHERS}::int
        ELSE ${MAX_RESULTS}::int
      END`,
    )
    .orderBy(sql`matches.rank`, foods.name, foods.id);
}
