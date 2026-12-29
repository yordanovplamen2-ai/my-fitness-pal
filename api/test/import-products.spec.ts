import type { FoundFood } from '@calorie-tracker/shared';
import { eq, or, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createFakeOpenFoodFacts, createProduct } from '../dev/fake-open-food-facts';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { foods, foodWords, productLookups, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { measureSearch } from '../src/foods/foods';
import { importProducts } from '../src/foods/import-products';
import { readSite } from '../src/site';
import {
  add,
  BANITSA,
  createBarcodes,
  createStart,
  findByBarcode,
  list,
  log,
  readDiary,
  search,
} from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const { openFoodFacts } = createFakeOpenFoodFacts();
const start = createStart(
  createApp(db, readSite({ SITE_OPEN: 'true' }), google.google, undefined, openFoodFacts),
  google,
);
const BARCODE = '3800123456787';
const OTHER = '96385074';
const LYUTENITSA = { product_name: 'Lyutenitsa', brands: 'Olineza' };
const CHANGED = {
  ...LYUTENITSA,
  product_name: 'Lyutenitsa hot',
  nutrients: { 'energy-kcal': 90, proteins: 3, carbohydrates: 13, fat: 2.5 },
};

function run(...products: Parameters<typeof createProduct>[]) {
  return importProducts(
    db,
    products.map((product) => JSON.stringify(createProduct(...product))),
  );
}

function readSaved(barcode = BARCODE) {
  return db.select().from(foods).where(eq(foods.barcode, barcode));
}

function countSaved() {
  return db.$count(foods, eq(foods.isFromOpenFoodFacts, true));
}

async function removeFoods(): Promise<void> {
  await db.delete(users);
  await db.delete(foods).where(or(foods.isShared, foods.isFromOpenFoodFacts));
  await db.delete(productLookups);
}

beforeEach(removeFoods);

afterAll(async () => {
  await removeFoods();
  await db.$client.end();
});

describe('importing products', () => {
  it('should let everyone find them by name and barcode', async () => {
    const report = await run([BARCODE, LYUTENITSA], [OTHER, { product_name_bg: 'Кисело мляко' }]);

    expect(report).toMatchObject({ read: 2, skipped: {}, added: 2, updated: 0, unchanged: 0 });
    const ana = await start('ana');
    const food = await findByBarcode(ana, BARCODE);
    expect(food).toMatchObject({
      name: 'Lyutenitsa, Olineza',
      calories: 80,
      addedBy: null,
      fromOpenFoodFacts: true,
    });
    expect(await search(ana, 'lyutenitsa')).toEqual([food]);
    expect(await search(ana, 'кисело мляко')).toMatchObject([{ barcode: OTHER }]);
  });

  it.each<[string, string, Parameters<typeof createProduct>[1]]>([
    ['shop barcode', '20123451', {}],
    ['invalid barcode', '3800123456788', {}],
    ['invalid barcode', '123', {}],
    ['not food', BARCODE, { product_type: 'beauty' }],
    ['no calories or macros', BARCODE, { nutrients: { proteins: 2, fat: 1, carbohydrates: 3 } }],
    ['no calories or macros', BARCODE, { source: 'estimate' }],
    ['no calories or macros', BARCODE, { per: 'serving' }],
    ['no calories or macros', BARCODE, { preparation: 'prepared' }],
    [
      'impossible values',
      BARCODE,
      { nutrients: { 'energy-kcal': 500, proteins: 60, carbohydrates: 60, fat: 2 } },
    ],
    [
      'impossible values',
      BARCODE,
      { nutrients: { 'energy-kcal': 5000, proteins: 2, carbohydrates: 6, fat: 2 } },
    ],
    [
      'impossible values',
      BARCODE,
      { nutrients: { 'energy-kcal': 80, proteins: -2, carbohydrates: 6, fat: 2 } },
    ],
    [
      "calories don't fit the macros",
      BARCODE,
      { nutrients: { 'energy-kcal': 500, proteins: 1, carbohydrates: 1, fat: 1 } },
    ],
    ['no name', BARCODE, { product_name: '' }],
  ])('should skip and count one with "%s" (%s, %j)', async (reason, barcode, product) => {
    const report = await run([barcode, product]);

    expect(report).toMatchObject({ read: 1, skipped: { [reason]: 1 }, added: 0 });
    expect(await countSaved()).toBe(0);
  });

  it('should skip and count lines that are no product, and a barcode that comes twice', async () => {
    const product = JSON.stringify(createProduct(BARCODE));
    const upcA = [createProduct('0042100005264'), createProduct('042100005264')];

    const report = await importProducts(db, [
      '{',
      'null',
      '5',
      '{}',
      product,
      product,
      ...upcA.map((other) => JSON.stringify(other)),
    ]);

    expect(report).toMatchObject({
      read: 8,
      skipped: { unreadable: 3, 'invalid barcode': 1, 'barcode twice': 2 },
      added: 2,
    });
  });

  it('should save more than one batch', async () => {
    const barcodes = createBarcodes(1200);

    const report = await run(...barcodes.map((barcode) => [barcode] as [string]));

    expect(report.added).toBe(1200);
    expect(await countSaved()).toBe(1200);
    expect(report.bytesAfter).toBeGreaterThanOrEqual(report.bytesBefore);
  });

  it('should keep what was saved when it stops, and finish the next time', async () => {
    const products = createBarcodes(700).map((barcode) => [barcode] as [string]);
    const insert = db.insert.bind(db);
    vi.spyOn(db, 'insert')
      .mockImplementationOnce(insert)
      .mockImplementationOnce(() => {
        throw new Error('Connection lost');
      });

    await expect(run(...products)).rejects.toThrow('Connection lost');
    const saved = await countSaved();
    expect(saved).toBe(500);

    expect(await run(...products)).toMatchObject({ added: 200, unchanged: 500 });
  });

  it('should save nothing when the file does not arrive whole', async () => {
    function* stop() {
      yield JSON.stringify(createProduct(BARCODE));
      throw new Error('Unexpected end of file');
    }

    await expect(importProducts(db, stop())).rejects.toThrow('Unexpected end');
    expect(await countSaved()).toBe(0);
  });
});

describe('importing products again', () => {
  it('should change nothing when they are the same', async () => {
    await run([BARCODE, LYUTENITSA]);
    const before = await readSaved();

    const report = await run([BARCODE, LYUTENITSA]);

    expect(report).toMatchObject({ added: 0, updated: 0, unchanged: 1, notImported: 0 });
    expect(await readSaved()).toEqual(before);
  });

  it('should update them, keep their ID, and leave past entries as they are', async () => {
    await run([BARCODE, LYUTENITSA]);
    const ana = await start('ana');
    const food = (await findByBarcode(ana, BARCODE)) as FoundFood;
    await log(ana, food.id, { serving: null, amount: 50 });
    const diary = await readDiary(ana);

    const report = await run([BARCODE, CHANGED]);

    expect(report).toMatchObject({ added: 0, updated: 1, unchanged: 0 });
    expect(await findByBarcode(ana, BARCODE)).toMatchObject({
      id: food.id,
      name: 'Lyutenitsa hot, Olineza',
      calories: 90,
    });
    expect(await search(ana, 'hot lyutenitsa')).toMatchObject([{ id: food.id }]);
    expect(await readDiary(ana)).toEqual(diary);
    expect(await readSaved()).toHaveLength(1);
  });

  it('should also update one that was saved by a scan', async () => {
    const scanned = '3810000000002';
    const ana = await start('ana');
    const food = await findByBarcode(ana, scanned);

    expect(await run([scanned, CHANGED])).toMatchObject({ added: 0, updated: 1 });

    expect(await findByBarcode(ana, scanned)).toMatchObject({ id: food?.id, calories: 90 });
  });

  it('should keep and count products that are gone, or not complete anymore', async () => {
    await run([BARCODE, LYUTENITSA], [OTHER]);

    const report = await run([BARCODE, { nutrients: {} }]);

    expect(report).toMatchObject({ added: 0, unchanged: 0, notImported: 2 });
    expect(await readSaved()).toHaveLength(1);
    expect(await readSaved(OTHER)).toHaveLength(1);
  });
});

describe('products of users', () => {
  it.each([{ fromOpenFoodFacts: false }, { fromOpenFoodFacts: true }])(
    'should stay as they are when shared, with %j',
    async (mark) => {
      const ana = await start('ana');
      await add(ana, { barcode: BARCODE, shared: true, ...mark });
      const before = await readSaved();

      expect(await run([BARCODE, LYUTENITSA])).toMatchObject({
        added: 0,
        updated: 0,
        unchanged: 0,
        keptFromUsers: 1,
      });

      expect(await readSaved()).toEqual(before);
      // Also when nobody owns it anymore.
      await ana.send('DELETE', `/api/account?userId=${ana.userId}`);
      expect(await run([BARCODE, LYUTENITSA])).toMatchObject({ added: 0, keptFromUsers: 1 });
      expect(await readSaved()).toMatchObject([{ name: BANITSA.name, isShared: true }]);
    },
  );

  it('should stay as they are when private, next to the imported one', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const own = await add(ana, { barcode: BARCODE, fromOpenFoodFacts: true });

    expect(await run([BARCODE, LYUTENITSA])).toMatchObject({ added: 1, keptFromUsers: 0 });

    expect(await list(ana)).toEqual([own]);
    expect((await findByBarcode(ana, BARCODE))?.id).toBe(own.id);
    expect((await findByBarcode(boris, BARCODE))?.name).toBe('Lyutenitsa, Olineza');
  });

  it('should stay as they are when they correct an imported one', async () => {
    await run([BARCODE, LYUTENITSA]);
    const ana = await start('ana');
    const original = await findByBarcode(ana, BARCODE);
    const copy = await add(ana, { copyOf: original?.id });

    await run([BARCODE, CHANGED]);

    expect(await list(ana)).toEqual([copy]);
    expect((await findByBarcode(ana, BARCODE))?.id).toBe(copy.id);
    expect(await search(ana, 'lyutenitsa')).toEqual([]);
  });

  it('should win when one is shared while the import saves the same barcode', async () => {
    const ana = await start('ana');
    const other = openDatabase(requireEnv('DATABASE_URL'));
    try {
      let importing: Promise<unknown> = Promise.resolve();
      await other.transaction(async (transaction) => {
        await transaction.insert(foods).values({
          ...BANITSA,
          ownerId: ana.userId,
          isShared: true,
          barcode: BARCODE,
        });
        importing = run([BARCODE, LYUTENITSA]);
        // The import waits for the user's product.
        await expect
          .poll(async () => {
            const { rows } = await other.execute(
              sql`SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE 'insert into "foods"%'`,
            );
            return rows.length;
          })
          .toBe(1);
      });

      expect(await importing).toMatchObject({ added: 0, updated: 0, keptFromUsers: 1 });
      expect(await readSaved()).toMatchObject([{ name: BANITSA.name, isShared: true }]);
    } finally {
      await other.$client.end();
    }
  });
});

describe('the words that a search uses', () => {
  const readWords = async (id: string) =>
    (await db.select().from(foodWords).where(eq(foodWords.foodId, id)))
      .map(({ word }) => word)
      .sort();

  it('should follow every change of a food, and go with it', async () => {
    const [food] = await db
      .insert(foods)
      .values({ ...BANITSA, name: 'Ice Cream, 5% Сладолед', otherNames: 'Gelato', isShared: true })
      .returning();
    // A user's food is found by its name without accents, which is in the other names.
    expect(await readWords(food.id)).toEqual(['gelato']);

    await db
      .update(foods)
      .set({ isShared: false, barcode: BARCODE, isFromOpenFoodFacts: true })
      .where(eq(foods.id, food.id));
    expect(await readWords(food.id)).toEqual(
      ['5', '5сладолед', 'cream', 'cream5', 'gelato', 'ice', 'icecream', 'сладолед'].sort(),
    );

    await db.update(foods).set({ name: 'Boza', otherNames: '' }).where(eq(foods.id, food.id));
    expect(await readWords(food.id)).toEqual(['boza']);

    await db.delete(foods).where(eq(foods.id, food.id));
    expect(await readWords(food.id)).toEqual([]);
  });

  it('should be measured without finding anything', async () => {
    const times = await measureSearch(db, crypto.randomUUID(), 'milk');

    expect(times).toHaveLength(2);
    expect(times.every((ms) => ms > 0)).toBe(true);
  });
});
