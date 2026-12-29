import { type FoodDetails, isShopBarcode, parseBarcode } from '@calorie-tracker/shared';
import { and, inArray, not, or, type SQL, sql } from 'drizzle-orm';
import type { Database } from '../db/database';
import { foods } from '../db/schema';
import { hasCaloriesAndMacros, type ProductAnswer, readProduct } from './read-product';

/** Neon's free plan has 1 GB per branch, and refuses all writes above it. */
export const STORAGE_LIMIT_BYTES = 1_000_000_000;
/** Leaves space for what users add. */
const MAX_IMPORT_BYTES = STORAGE_LIMIT_BYTES / 2;
const BATCH_SIZE = 500;

/** Why a product is not imported. */
export type SkipReason =
  | 'unreadable'
  | 'not food'
  | 'invalid barcode'
  | 'shop barcode'
  | 'barcode twice'
  | 'no name'
  | 'no calories or macros'
  | 'impossible values'
  | "calories don't fit the macros";

/** What an import did. */
export interface ImportReport {
  /** The products sold in Bulgaria that were in the download. */
  read: number;
  readonly skipped: Partial<Record<SkipReason, number>>;
  added: number;
  updated: number;
  unchanged: number;
  /** A user shares a product with the barcode, so theirs stays. */
  keptFromUsers: number;
  /** Earlier products that are gone from the download, or were skipped this time. They stay. */
  notImported: number;
  readonly bytesBefore: number;
  bytesAfter: number;
}

/** A product that can be imported. */
interface Product extends FoodDetails {
  readonly nameBg: string | null;
  readonly barcode: string;
  readonly otherNames: string;
}

/**
 * Adds and updates products from Open Food Facts. What users added, corrected or shared stays as it
 * is, and so do products that are no longer in the download, because diaries refer to them.
 *
 * Each batch is saved on its own. When the import stops, the database can be used, and the next
 * import does the rest.
 *
 * @param db - The database, with all migrations applied.
 * @param lines - The products, each as JSON.
 * @returns What it did.
 * @throws Error when the database is too full.
 */
export async function importProducts(
  db: Database,
  lines: AsyncIterable<string> | Iterable<string>,
): Promise<ImportReport> {
  const bytesBefore = await readDatabaseSize(db);
  const report: ImportReport = {
    read: 0,
    skipped: {},
    added: 0,
    updated: 0,
    unchanged: 0,
    keptFromUsers: 0,
    notImported: 0,
    bytesBefore,
    bytesAfter: bytesBefore,
  };
  const products = await readProducts(lines, report);
  for (let start = 0; start < products.length; start += BATCH_SIZE) {
    if ((await readDatabaseSize(db)) > MAX_IMPORT_BYTES) {
      throw Object.assign(new Error('The database is too full for more products'), {
        code: 'database_too_full',
      });
    }
    await saveBatch(db, products.slice(start, start + BATCH_SIZE), report);
  }
  // Lets the search use its index at once.
  await db.execute(sql`VACUUM (ANALYZE) foods, food_words`);
  const saved = report.added + report.updated + report.unchanged;
  report.notImported = (await db.$count(foods, isSavedFromOpenFoodFacts)) - saved;
  report.bytesAfter = await readDatabaseSize(db);
  return report;
}

/** The products that no user changed or shared. */
const isSavedFromOpenFoodFacts = and(
  foods.isFromOpenFoodFacts,
  sql`${foods.ownerId} IS NULL`,
  not(foods.isShared),
) as SQL;

async function readProducts(
  lines: AsyncIterable<string> | Iterable<string>,
  report: ImportReport,
): Promise<Product[]> {
  const products = new Map<string, Product>();
  for await (const line of lines) {
    report.read++;
    const product = selectProduct(line);
    const reason =
      typeof product === 'string'
        ? product
        : products.has(product.barcode)
          ? 'barcode twice'
          : undefined;
    if (reason) {
      report.skipped[reason] = (report.skipped[reason] ?? 0) + 1;
    } else if (typeof product !== 'string') {
      products.set(product.barcode, product);
    }
  }
  // In one order, so that two imports at once can't wait for each other.
  return [...products.values()].sort((a, b) => (a.barcode < b.barcode ? -1 : 1));
}

/** Applies the same checks as the lookup of a barcode. */
function selectProduct(line: string): Product | SkipReason {
  let answer: ProductAnswer | null;
  try {
    answer = JSON.parse(line) as ProductAnswer | null;
  } catch {
    return 'unreadable';
  }
  if (typeof answer !== 'object' || answer === null) {
    return 'unreadable';
  }
  if ((answer.product_type ?? 'food') !== 'food') {
    return 'not food';
  }
  const { barcode } = parseBarcode(typeof answer.code === 'string' ? answer.code : '');
  if (barcode === null) {
    return 'invalid barcode';
  }
  if (isShopBarcode(barcode)) {
    return 'shop barcode';
  }
  const product = readProduct(answer);
  if (product?.food) {
    const { nameBg, otherNames } = product;
    return { ...product.food, nameBg, barcode, otherNames };
  }
  if (!hasCaloriesAndMacros(answer)) {
    return 'no calories or macros';
  }
  const { calories, protein, carbs, fat } = product?.incomplete.nutrients ?? {};
  if ([calories, protein, carbs, fat].some((amount) => amount == null)) {
    return 'impossible values';
  }
  return product?.incomplete.name ? "calories don't fit the macros" : 'no name';
}

const UPDATED = [
  'name',
  'nameBg',
  'otherNames',
  'calories',
  'protein',
  'carbs',
  'fat',
  'fibre',
  'sugar',
  'saturatedFat',
  'salt',
  'servings',
] as const satisfies (keyof Product)[];

async function saveBatch(
  db: Database,
  products: readonly Product[],
  report: ImportReport,
): Promise<void> {
  const excluded = (key: (typeof UPDATED)[number]) =>
    sql`excluded.${sql.identifier(foods[key].name)}`;
  const list = (values: SQL[]) => sql`(${sql.join(values, sql`, `)})`;
  const saved = await db
    .insert(foods)
    .values(products.map((product) => ({ ...product, isFromOpenFoodFacts: true })))
    .onConflictDoUpdate({
      target: foods.barcode,
      targetWhere: or(foods.isShared, sql`${foods.ownerId} IS NULL`),
      set: Object.fromEntries(UPDATED.map((key) => [key, excluded(key)])),
      // One that a user shares meanwhile is checked here, too.
      setWhere: sql`${isSavedFromOpenFoodFacts}
        AND ${list(UPDATED.map((key) => sql`${foods[key]}`))} IS DISTINCT FROM ${list(UPDATED.map(excluded))}`,
    })
    // Only a new row has no earlier version.
    .returning({ isNew: sql<boolean>`xmax = 0` });
  const barcodes = products.map(({ barcode }) => barcode);
  const stored = await db.$count(
    foods,
    and(isSavedFromOpenFoodFacts, inArray(foods.barcode, barcodes)),
  );
  const added = saved.filter(({ isNew }) => isNew).length;
  report.added += added;
  report.updated += saved.length - added;
  report.unchanged += stored - saved.length;
  report.keptFromUsers += products.length - stored;
}

async function readDatabaseSize(db: Database): Promise<number> {
  const { rows } = await db.execute<{ bytes: string }>(
    sql`SELECT pg_database_size(current_database()) AS bytes`,
  );
  return Number(rows[0].bytes);
}
