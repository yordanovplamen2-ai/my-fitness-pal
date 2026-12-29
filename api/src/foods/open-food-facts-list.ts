import { and, eq, type SQL, sql } from 'drizzle-orm';
import type { Database } from '../db/database';
import { foods } from '../db/schema';
import { isForEveryone } from './visible-foods';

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
 * @returns The list as JSON, which the database writes, because Workers have little time for it.
 */
export async function exportOpenFoodFactsProducts(db: Database): Promise<string> {
  const { rows } = await db.execute<{ json: string }>(sql`
    SELECT (${JSON.stringify(HEADER)}::jsonb || jsonb_build_object('products', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'barcode', ${foods.barcode},
          'name', ${foods.name},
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
        )
        ORDER BY ${foods.barcode}
      ),
      '[]'
    )))::text AS json
    FROM ${foods}
    WHERE ${and(eq(foods.isFromOpenFoodFacts, true), isForEveryone) as SQL}
  `);
  return rows[0].json;
}
