import {
  type FindBarcodeRequest,
  type FindBarcodeResponse,
  type FoundFood,
  type FrequentFoodsResponse,
  hasEveryWord,
  isFromVolunteers,
  MAX_FOOD_QUERY_LENGTH,
  type QueryWord,
  readQueryWords,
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
import { foods, foodWords } from '../db/schema';
import { readBarcode } from '../read-request';
import { foundColumns, shownColumns } from './food-columns';
import { searchUsda, type Usda } from './usda';
import type { UsdaFoodDetails } from './read-usda-food';
import { lookUpProduct } from './look-up-product';
import type { OpenFoodFacts } from './open-food-facts';
import { findFrequentFoods, isLoggedBy } from './logged-foods';
import { exportOpenFoodFactsProducts } from './open-food-facts-list';
import { countUsdaLookup } from './save-usda-food';
import { isCorrectedBy, isForEveryone, isFromOthers, isVisibleTo } from './visible-foods';

/**
 * How many foods a search shows of our own with the user's, as many products from Open Food Facts, and
 * as many that the user logged before, wherever they are from.
 * Each source has its own limit, so that the thousands of products push out nothing else.
 */
const MAX_RESULTS = 25;
/** How many products from Open Food Facts can come before our own foods. The others come last. */
const MAX_PRODUCTS_FIRST = 10;
/** The same for the foods that other users shared. */
const MAX_RESULTS_FROM_USERS = 10;

/** Looking for typos takes most of the time of a search, and grows with each name. */
const MAX_NAMES_WITH_TYPOS = 8;

/** A food to find by its name. */
export interface WantedFood {
  readonly name: string;
  /**
   * A regular expression for a serving. Of the foods that match equally well, one with such a serving
   * comes first.
   */
  readonly serving: string | null;
}

interface RankedFood {
  readonly food: FoundFood;
  /** Whether the user logged it before. */
  readonly isLogged: boolean;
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

  app.get('/foods/frequent', async (c) => {
    return c.json<FrequentFoodsResponse>({ foods: await findFrequentFoods(db, c.var.user.id) });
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
    const after = c.req.query('after');
    c.header('Content-Type', 'application/json');
    return c.body(
      await exportOpenFoodFactsProducts(db, after === undefined ? null : readBarcode(after)),
    );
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
 * A word matches in singular and plural, in Bulgarian also with an article and in other genders, as
 * the start of a longer one, or as two words without the space. Typos and Bulgarian words in Latin
 * letters are only considered when nothing matches without them. A match from another user or from
 * Open Food Facts does not count for this, because its name can have a typo itself.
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
  const visible = isSearchedBy(userId);
  const found = await findFoods(db, userId, [words], { allowTypos: false, among: visible });
  if (found.some(({ food }) => !isFromVolunteers(food))) {
    return arrange(found);
  }
  const among = found.length > 0 ? (and(visible, not(isFromOthers(userId))) as SQL) : visible;
  const withTypos = await findFoods(db, userId, [words], { allowTypos: true, among });
  return arrange([...found, ...withTypos]);
}

/**
 * Moves the products after the first few to the end, so that our own foods stay near the top. The
 * ones that the user logged before stay where they are.
 */
function arrange(found: readonly RankedFood[]): FoundFood[] {
  const isNewProduct = ({ food, isLogged }: RankedFood) =>
    !isLogged && food.fromOpenFoodFacts && food.addedBy === null;
  const last = new Set(found.filter(isNewProduct).slice(MAX_PRODUCTS_FIRST));
  return [...found.filter((ranked) => !last.has(ranked)), ...last].map(({ food }) => food);
}

/**
 * Finds the food that comes first in the search for each of several names. One request to the database
 * looks for all of them, and another one for the ones that only match with a typo.
 *
 * @param db - The database.
 * @param userId - The user who searches.
 * @param wanted - The names.
 * @returns The food for each name, or `null` when there is none.
 */
export async function findBestFoods(
  db: Database,
  userId: string,
  wanted: readonly WantedFood[],
): Promise<(FoundFood | null)[]> {
  const best = wanted.map((): FoundFood | null => null);
  const searches = wanted
    .map(({ name, serving }, index) => ({ index, words: readQueryWords(name), serving }))
    .filter(({ words }) => words.length > 0);
  const find = async (some: typeof searches, allowTypos: boolean) => {
    if (some.length === 0) {
      return;
    }
    const found = await findFoods(
      db,
      userId,
      some.map(({ words }) => words),
      {
        allowTypos,
        among: isSearchedBy(userId),
        onlyFirstWith: some.map(({ serving }) => serving),
      },
    );
    for (const { search, food } of found) {
      best[some[search].index] ??= food;
    }
  };
  await find(searches, false);
  const missing = searches.filter(({ index }) => best[index] === null);
  await find(missing.slice(0, MAX_NAMES_WITH_TYPOS), true);
  return best;
}

/**
 * The foods that a search looks through: those that the user can see, without the ones they corrected.
 *
 * @param userId - The user who searches.
 * @returns The condition.
 */
export function isSearchedBy(userId: string): SQL {
  return and(isVisibleTo(userId), not(isCorrectedBy(userId))) as SQL;
}

/**
 * Measures the two steps of a search in the database, without the way there.
 *
 * @param db - The database.
 * @param userId - The user who searches.
 * @param query - What the user typed.
 * @returns The milliseconds without typos, and with them, which many searches don't need.
 */
export async function measureSearch(
  db: Database,
  userId: string,
  query: string,
): Promise<readonly [exact: number, typos: number]> {
  const measure = async (allowTypos: boolean) => {
    const search = findFoods(db, userId, [readQueryWords(query)], {
      allowTypos,
      among: isSearchedBy(userId),
    });
    const { rows } = await db.execute<{ 'QUERY PLAN': [Record<string, number>] }>(
      sql`EXPLAIN (ANALYZE, FORMAT JSON) ${search}`,
    );
    const [plan] = rows[0]['QUERY PLAN'];
    return plan['Planning Time'] + plan['Execution Time'];
  };
  return [await measure(false), await measure(true)];
}

/**
 * Finds the foods for one of the two steps of one or more searches.
 *
 * The order is by how exact the worst match is, then foods from other users and Open Food Facts come
 * last unless the user logged them before, then by how exact all matches are, then foods that the
 * user logged before come first, then foods with every word in the name, then foods that are what was
 * typed ("White rice" for "rice", not "Rice pudding"), then shorter names.
 *
 * @param db - The database.
 * @param userId - The user who searches.
 * @param searches - The words of each search, at least one.
 * @param options - `allowTypos` also finds foods that only match with a typo, `among` limits the foods,
 *   and `onlyFirstWith` leaves out all but the best of each source. It has {@link WantedFood.serving}
 *   for each search.
 * @returns The best matches first, for one search after the other. `search` is the index of the search.
 */
function findFoods(
  db: Database,
  userId: string,
  searches: readonly (readonly QueryWord[])[],
  {
    allowTypos,
    among,
    onlyFirstWith,
  }: {
    readonly allowTypos: boolean;
    readonly among: SQL;
    readonly onlyFirstWith?: readonly (string | null)[];
  },
) {
  // Several searches can have the same word.
  const words = [...new Map(searches.flat().map((word) => [word.text, word])).values()];
  const wanted = searches.flatMap((search, index) =>
    search.map(({ text }) => ({
      search: index,
      text,
      words: search.length,
      serving: onlyFirstWith?.[index] ?? null,
    })),
  );
  // What each word of the search can stand for, and how far it is from what was typed: 0 is the word
  // itself, 1 the start of a longer word, 2 a Bulgarian word in Latin letters, and the rest are typos
  // and other forms of such a Bulgarian word. The first two can use the index.
  const exactCosts = sql`
    SELECT text, form AS word, 0 AS cost FROM query CROSS JOIN unnest(forms) AS form
    UNION ALL
    SELECT text, word, 1 FROM query
    CROSS JOIN LATERAL (
      SELECT DISTINCT word FROM ${foodWords}
      WHERE word > text AND word < text || chr(1114111)
    ) AS longer`;
  // Compares with every word once, however many foods have it. The length rules out most of them.
  const typoCosts = sql`
    UNION ALL
    SELECT text, word, 2 FROM query CROSS JOIN unnest("inCyrillic") AS word
    UNION ALL
    SELECT text, word, 4 FROM query CROSS JOIN unnest("cyrillicForms") AS word
    UNION ALL
    SELECT text, word, 3 FROM query CROSS JOIN unnest(swapped) AS word
    UNION ALL
    SELECT text, word, 2 + levenshtein_less_equal(word, form, typos)
    FROM (
      SELECT text, typos, form, length(form) - typos AS shortest, length(form) + typos AS longest
      FROM query CROSS JOIN unnest("closeForms") AS form
      WHERE typos > 0
      OFFSET 0
    ) AS all_forms
    INNER JOIN all_words
      ON size >= shortest AND size <= longest AND levenshtein_less_equal(word, form, typos) <= typos
    UNION ALL
    SELECT text, word, 5 + distance
    FROM query
    INNER JOIN all_words ON size > length(text)
    CROSS JOIN LATERAL (
      SELECT least(
        levenshtein_less_equal(left(word, length(text)), text, typos),
        levenshtein_less_equal(left(word, length(text) + 1), text, typos)
      ) AS distance
    ) AS starts
    WHERE length(text) > 4 AND distance <= typos`;
  const source = sql`CASE
    WHEN is_logged THEN 'logged'
    WHEN NOT ${isFromOthers(userId)} THEN 'own'
    WHEN ${foods.isShared} THEN 'user'
    ELSE 'open food facts'
  END`;
  const matches = sql`(
    WITH query AS (
      SELECT *
      FROM jsonb_to_recordset(${JSON.stringify(words)}::jsonb)
        AS query (
          text text, forms text[], "closeForms" text[], "inCyrillic" text[], "cyrillicForms" text[],
          swapped text[], typos int
        )
      -- PostgreSQL would expect 100 words and compile the query first, which takes much longer.
      LIMIT ${words.length}
    ),
    wanted AS (
      SELECT *
      FROM jsonb_to_recordset(${JSON.stringify(wanted)}::jsonb)
        AS wanted (search int, text text, words int, serving text)
      LIMIT ${wanted.length}
    ),
    ${
      allowTypos
        ? sql`all_words AS MATERIALIZED (
            SELECT word, length(word) AS size FROM (SELECT DISTINCT word FROM ${foodWords}) AS words
          ),`
        : sql``
    }
    word_costs AS MATERIALIZED (${exactCosts} ${allowTypos ? typoCosts : sql``}),
    word_matches AS (
      SELECT DISTINCT ON (food_id, text) food_id, text, cost, in_name, is_main, name_length
      FROM word_costs
      INNER JOIN ${foodWords} USING (word)
      ORDER BY food_id, text, cost, in_name DESC, is_main DESC
    ),
    complete AS (
      SELECT
        search,
        food_id,
        max(cost) AS worst_cost,
        sum(cost) AS total_cost,
        ARRAY[
          (NOT bool_and(in_name))::int,
          (NOT bool_or(is_main))::int,
          min(name_length)
        ] AS details,
        max(serving) AS serving
      FROM word_matches
      INNER JOIN wanted USING (text)
      GROUP BY search, food_id
      HAVING count(*) = max(words)
    ),
    ranked AS (
      SELECT
        search,
        ${foods.id} AS food_id,
        ${foods.name} AS food_name,
        ${source} AS source,
        ARRAY[
          worst_cost,
          (${isFromOthers(userId)} AND NOT is_logged)::int,
          total_cost,
          (NOT is_logged)::int
        ] || details || (
          serving IS NOT NULL AND NOT EXISTS (
            SELECT FROM jsonb_array_elements(${foods.servings}) AS own
            WHERE own ->> 'name' ~* serving
          )
        )::int AS rank
      FROM complete
      INNER JOIN ${foods} ON ${foods.id} = food_id
      -- Without OFFSET, PostgreSQL would look it up again for each use.
      CROSS JOIN LATERAL (SELECT ${isLoggedBy(userId)} AS is_logged OFFSET 0) AS history
      WHERE ${among}
    )
    SELECT
      *,
      row_number() OVER (PARTITION BY search, source ORDER BY rank, food_name, food_id) AS place
    FROM ranked
  ) AS matches`;
  return db
    .select({
      search: sql<number>`matches.search`,
      food: foundColumns(userId),
      isLogged: sql<boolean>`matches.source = 'logged'`,
    })
    .from(foods)
    .innerJoin(matches, eq(foods.id, sql`matches.food_id`))
    .where(
      sql`matches.place <= CASE
        WHEN ${onlyFirstWith !== undefined} THEN 1
        WHEN matches.source = 'user' THEN ${MAX_RESULTS_FROM_USERS}::int
        ELSE ${MAX_RESULTS}::int
      END`,
    )
    .orderBy(sql`matches.search`, sql`matches.rank`, foods.name, foods.id);
}
