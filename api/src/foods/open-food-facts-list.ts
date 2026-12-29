import { and, eq, gt, type SQL, sql } from 'drizzle-orm';
import type { Database } from '../db/database';
import { foods } from '../db/schema';
import { isForEveryone } from './visible-foods';

/** How many products one answer has, so that it fits into the 10 ms of a Worker. */
const PAGE_SIZE = 1000;

const HEADER = {
  notice:
    'Contains information from Open Food Facts, which is made available here under the Open Database License (ODbL).',
  source: 'https://openfoodfacts.org',
  licence: 'https://opendatacommons.org/licenses/odbl/1-0/',
  units:
    'Per 100 g, or per 100 ml with 1 ml as 1 g. Calories in kcal, the rest in grams. null is unknown.',
};

/**
 * Lists the products with values from Open Food Facts that everyone can find. Their licence asks us
 * to offer this list to everyone who uses it (ADR-0008). Private foods are not in it.
 *
 * @param db - The database.
 * @param after - The barcode after which this part starts, or `null` for the first part.
 * @returns A {@link ProductListResponse} as JSON, which the database writes, because Workers have
 *   little time for it.
 */
export async function exportOpenFoodFactsProducts(
  db: Database,
  after: string | null,
): Promise<string> {
  const { rows } = await db.execute<{ json: string }>(sql`
    WITH page AS (
      SELECT
        ${foods.barcode} AS barcode,
        jsonb_build_object(
          'barcode', ${foods.barcode},
          'name', ${foods.name},
          'nameBg', ${foods.nameBg},
          'otherNames', ${foods.otherNames},
          'changedByUser', ${foods.isShared},
          'calories', ${foods.calories},
          'protein', ${foods.protein},
          'carbs', ${foods.carbs},
          'fat', ${foods.fat},
          'fibre', ${foods.fibre},
          'sugar', ${foods.sugar},
          'saturatedFat', ${foods.saturatedFat},
          'salt', ${foods.salt},
          'servings', ${foods.servings}
        ) AS product
      FROM ${foods}
      WHERE ${
        and(
          eq(foods.isFromOpenFoodFacts, true),
          isForEveryone,
          after === null ? undefined : gt(foods.barcode, after),
        ) as SQL
      }
      ORDER BY ${foods.barcode}
      LIMIT ${PAGE_SIZE}
    )
    SELECT (${JSON.stringify(HEADER)}::jsonb || jsonb_build_object(
      'products', coalesce(jsonb_agg(product ORDER BY barcode), '[]'),
      'next', CASE WHEN count(*) = ${PAGE_SIZE} THEN max(barcode) END
    ))::text AS json
    FROM page
  `);
  return rows[0].json;
}
