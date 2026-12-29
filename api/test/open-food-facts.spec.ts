import type { FindBarcodeResponse } from '@calorie-tracker/shared';
import { eq, or, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import {
  createFakeOpenFoodFacts,
  createProduct,
  type FakeOpenFoodFactsFaults,
} from '../dev/fake-open-food-facts';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { foods, productLookups, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { loadGenericFoods } from '../src/foods/load-generic-foods';
import { MAX_PRODUCT_LOOKUPS_PER_HOUR } from '../src/foods/look-up-product';
import { createOpenFoodFacts, type OpenFoodFacts } from '../src/foods/open-food-facts';
import { readSite } from '../src/site';
import {
  add,
  MEKITSA,
  createBarcodes,
  createStart,
  DAY,
  edit,
  findByBarcode,
  list,
  log,
  readDiary,
  remove,
  save,
  search,
  type User,
} from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const site = readSite({ SITE_OPEN: 'true' });
const BARCODE = '3800123456787';
const HALF_KNOWN = '96385074';
const UNKNOWN = '0042100005264';
const PINDZHUR = {
  name: 'Pindzhur, Olineza',
  calories: 80,
  protein: 2,
  carbs: 12,
  fat: 2.5,
  fibre: null,
  sugar: null,
  saturatedFat: null,
  salt: 1.1,
  servings: [],
};
const PRODUCTS = [
  createProduct(BARCODE, {
    product_name: 'Pindzhur',
    brands: 'Olineza',
    nutrients: { 'energy-kcal': 80, proteins: 2, carbohydrates: 12, fat: 2.5, salt: 1.1 },
  }),
  createProduct(HALF_KNOWN, { product_name: 'Katak', nutrients: { proteins: 14, salt: 3 } }),
];

let faults: FakeOpenFoodFactsFaults;
let fake: ReturnType<typeof createFakeOpenFoodFacts>;
let start: ReturnType<typeof createStart>;

function use(changes: Partial<OpenFoodFacts> = {}): void {
  const openFoodFacts = { ...fake.openFoodFacts, ...changes };
  start = createStart(createApp(db, site, google.google, undefined, openFoodFacts), google);
}

async function removeFoods(): Promise<void> {
  await db.delete(users);
  await db.delete(foods).where(or(foods.isShared, foods.isFromOpenFoodFacts));
  await db.delete(productLookups);
}

async function scan(user: User, barcode = BARCODE): Promise<FindBarcodeResponse> {
  const response = await user.send('POST', '/api/foods/find-barcode', { barcode });
  expect(response.status).toBe(200);
  return (await response.json()) as FindBarcodeResponse;
}

async function download(user: User, after = '') {
  const response = await user.send('GET', `/api/foods/open-food-facts${after}`);
  expect(response.status).toBe(200);
  return (await response.json()) as {
    licence: string;
    products: Record<string, unknown>[];
    next: string | null;
  };
}

function readSaved() {
  return db.select().from(foods).where(eq(foods.barcode, BARCODE));
}

beforeEach(async () => {
  await removeFoods();
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DAY}T12:00:00Z`) });
  vi.spyOn(console, 'error').mockReturnValue();
  faults = {};
  fake = createFakeOpenFoodFacts(PRODUCTS, faults);
  use();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await removeFoods();
  await db.$client.end();
});

describe('a product that Open Food Facts has', () => {
  it('should be saved, and be ready to log and to find for everyone', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];

    const { food, ...rest } = await scan(ana);

    expect(food).toEqual({
      ...PINDZHUR,
      nameBg: null,
      id: expect.any(String) as string,
      addedBy: null,
      barcode: BARCODE,
      fromOpenFoodFacts: true,
    });
    expect(rest).toEqual({ incomplete: null, lookupFailed: false });
    expect(await scan(boris)).toEqual({ food, ...rest });
    expect(await search(boris, 'pindzhur')).toEqual([food]);
    expect((await log(boris, food?.id ?? '', { serving: null, amount: 50 })).status).toBe(200);
    expect(await readDiary(boris)).toMatchObject([{ name: PINDZHUR.name, grams: 50 }]);
    expect(fake.requests).toHaveLength(1);
  });

  it('should be asked for with only the barcode, and the name and version of the app', async () => {
    await scan(await start('ana'));

    const [{ url, headers }] = fake.requests;
    expect(url.origin + url.pathname).toBe(
      `https://world.openfoodfacts.org/api/v3.6/product/${BARCODE}`,
    );
    expect([...url.searchParams.keys()]).toEqual(['fields']);
    expect(headers).toEqual({ 'User-Agent': 'CalorieTracker/test', Accept: 'application/json' });
  });

  it('should be asked for with the contact address once there is one', async () => {
    use({ contactEmail: 'app@example.com' });
    await scan(await start('ana'));

    const [{ headers }] = fake.requests;
    expect(headers['User-Agent']).toBe('CalorieTracker/test (app@example.com)');
  });

  it('should be saved once when several users scan it at once', async () => {
    const all = await Promise.all(['ana', 'boris', 'vera'].map((name) => start(name)));

    const answers = await Promise.all(all.map((user) => scan(user)));

    expect(new Set(answers.map(({ food }) => food?.id)).size).toBe(1);
    expect(answers[0].food?.id).toBeTypeOf('string');
    expect(await readSaved()).toHaveLength(1);
  });

  it('should not become a second one when a user shares it meanwhile', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const { request } = fake.openFoodFacts;
    use({
      request: async (...parameters) => {
        await add(ana, { barcode: BARCODE, shared: true });
        return request(...parameters);
      },
    });
    const slow = await start('boris');

    expect((await scan(slow)).food).toMatchObject({ name: MEKITSA.name, addedBy: 'other' });
    expect(await readSaved()).toHaveLength(1);
    expect(await findByBarcode(boris, BARCODE)).not.toBeNull();
  });

  it('should refuse to be shared a second time, but allow a corrected copy', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const { food } = await scan(ana);

    expect((await save(boris, { barcode: BARCODE, shared: true })).status).toBe(423);
    const copy = await add(boris, { copyOf: food?.id });

    expect(copy).toMatchObject({ copyOf: food?.id, barcode: BARCODE, fromOpenFoodFacts: true });
    expect((await scan(boris)).food).toMatchObject({ id: copy.id, addedBy: 'me' });
    expect(await search(boris, 'pindzhur')).toEqual([]);
    expect((await scan(ana)).food?.id).toBe(food?.id);
    expect(await search(ana, 'mekitsa')).toEqual([]);
  });

  it('should stay as it is when the generic foods are loaded again', async () => {
    const ana = await start('ana');
    const { food } = await scan(ana);

    await loadGenericFoods(db);

    expect(await scan(ana)).toMatchObject({ food });
    expect(fake.requests).toHaveLength(1);
  });

  it('should not be asked for when the user or someone else added it', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const own = await add(ana, { barcode: BARCODE });
    await add(boris, { barcode: HALF_KNOWN, shared: true });

    expect((await scan(ana)).food?.id).toBe(own.id);
    expect((await scan(ana, HALF_KNOWN)).food?.addedBy).toBe('other');
    expect(fake.requests).toEqual([]);
  });
});

describe('a product that Open Food Facts knows in part', () => {
  it('should not be saved, and return the known values', async () => {
    const ana = await start('ana');

    expect(await scan(ana, HALF_KNOWN)).toEqual({
      food: null,
      incomplete: {
        name: 'Katak',
        nutrients: {
          calories: null,
          protein: 14,
          carbs: null,
          fat: null,
          fibre: null,
          sugar: null,
          saturatedFat: null,
          salt: 3,
        },
        servings: [],
      },
      lookupFailed: false,
    });
    expect(await search(ana, 'katak')).toEqual([]);
  });

  it('should keep its origin when a user adds and changes it', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const own = await add(ana, { barcode: HALF_KNOWN, fromOpenFoodFacts: true });

    expect(own.fromOpenFoodFacts).toBe(true);
    expect((await findByBarcode(ana, HALF_KNOWN))?.fromOpenFoodFacts).toBe(true);
    expect((await scan(boris, HALF_KNOWN)).food).toBeNull();

    await edit(ana, own, { shared: true, fromOpenFoodFacts: false });

    expect(await list(ana)).toMatchObject([{ shared: true, fromOpenFoodFacts: true }]);
    expect((await scan(boris, HALF_KNOWN)).food).toMatchObject({
      addedBy: 'other',
      fromOpenFoodFacts: true,
    });
  });

  it('should need a barcode', async () => {
    const ana = await start('ana');

    expect((await save(ana, { fromOpenFoodFacts: true })).status).toBe(400);
  });
});

describe('a product that Open Food Facts does not have', () => {
  it('should be remembered as unknown for an hour only', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const unknown = { food: null, incomplete: null, lookupFailed: false };

    expect(await scan(ana, UNKNOWN)).toEqual(unknown);
    expect(await scan(boris, UNKNOWN)).toEqual(unknown);
    expect(fake.requests).toHaveLength(1);

    vi.setSystemTime(new Date(`${DAY}T13:00:00Z`));
    expect(await scan(boris, UNKNOWN)).toEqual(unknown);
    expect(fake.requests).toHaveLength(2);
    expect(await db.$count(productLookups)).toBe(1);
  });

  it('should still be found when a user shares it within that hour', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    await scan(ana, UNKNOWN);
    await add(ana, { barcode: UNKNOWN, shared: true });

    expect((await scan(boris, UNKNOWN)).food?.name).toBe(MEKITSA.name);
  });

  it('should be unknown when it is not food', async () => {
    faults.problem = 'not-food';

    expect(await scan(await start('ana'))).toMatchObject({ food: null, lookupFailed: false });
  });

  it.each(['20123451', '2212345678907', '0212345678909', '0000001234572'])(
    'should not be asked for with the shop barcode %s',
    async (barcode) => {
      expect(await scan(await start('ana'), barcode)).toEqual({
        food: null,
        incomplete: null,
        lookupFailed: false,
      });
      expect(fake.requests).toEqual([]);
    },
  );
});

describe('when the lookup fails', () => {
  it.each(['down', 'nonsense', 'refused', 'moved'] as const)(
    'should say so when Open Food Facts is %s, and ask again the next time',
    async (problem) => {
      const ana = await start('ana');
      faults.problem = problem;

      expect(await scan(ana)).toEqual({ food: null, incomplete: null, lookupFailed: true });
      expect(JSON.stringify(vi.mocked(console.error).mock.calls)).toContain('Open Food Facts');
      expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(BARCODE);

      faults.problem = undefined;
      expect((await scan(ana)).food).not.toBeNull();
    },
  );

  it('should give up after a few seconds', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
    use({ request: (_, __, signal) => Promise.reject(signal.reason as Error) });

    expect(await scan(await start('ana'))).toMatchObject({ lookupFailed: true });
    expect(timeout).toHaveBeenLastCalledWith(5000);
  });

  it('should refuse an answer about another product', async () => {
    use({
      request: () =>
        Promise.resolve({
          status: 200,
          location: null,
          body: JSON.stringify({ product: createProduct(HALF_KNOWN) }),
        }),
    });

    expect(await scan(await start('ana'))).toMatchObject({ food: null, lookupFailed: true });
  });

  it('should say so without Open Food Facts', async () => {
    start = createStart(createApp(db, site, google.google), google);

    expect(await scan(await start('ana'))).toMatchObject({ food: null, lookupFailed: true });
  });
});

describe('the limits', () => {
  const barcodes = createBarcodes(40, '381');

  it('should stop a user after some lookups within an hour, also at once', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];

    const answers = await Promise.all(barcodes.map((barcode) => scan(ana, barcode)));

    expect(answers.filter(({ food }) => food)).toHaveLength(MAX_PRODUCT_LOOKUPS_PER_HOUR);
    expect(answers.filter(({ lookupFailed }) => lookupFailed)).toHaveLength(10);
    expect((await scan(boris)).food).not.toBeNull();
    expect((await scan(ana, barcodes[0])).lookupFailed).toBe(
      answers[0].food ? false : answers[0].lookupFailed,
    );
    vi.setSystemTime(new Date(`${DAY}T13:00:01Z`));
    const missing = barcodes[answers.findIndex(({ food }) => !food)];
    expect((await scan(ana, missing)).food).not.toBeNull();
  });

  it('should ask Open Food Facts only as often per minute as they allow', async () => {
    use({ maxPerMinute: 3 });
    const all = await Promise.all(['ana', 'boris'].map((name) => start(name)));

    const answers = await Promise.all(
      barcodes.slice(0, 6).map((barcode, index) => scan(all[index % 2], barcode)),
    );

    expect(answers.filter(({ lookupFailed }) => lookupFailed)).toHaveLength(3);
    expect(fake.requests).toHaveLength(3);
    vi.setSystemTime(new Date(`${DAY}T12:01:01Z`));
    expect((await scan(all[0])).food).not.toBeNull();
  });

  it('should stay within what they allow for both sites together', () => {
    expect(createOpenFoodFacts(site).maxPerMinute * 2).toBeLessThanOrEqual(15);
  });

  it('should not note who looked for what', async () => {
    await scan(await start('ana'));

    const { rows } = await db.execute(sql`SELECT * FROM ${productLookups}`);

    expect(Object.keys(rows[0]).sort()).toEqual(['barcode', 'id', 'is_unknown', 'looked_up_at']);
  });
});

describe('the list to download', () => {
  it('should have what everyone can find of Open Food Facts, and nothing else', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const { food } = await scan(ana);
    await add(ana, { name: 'Shared', barcode: HALF_KNOWN, fromOpenFoodFacts: true, shared: true });
    await add(ana, { name: 'Private', barcode: UNKNOWN, fromOpenFoodFacts: true });
    await add(ana, { name: 'Copy', copyOf: food?.id });
    await add(ana, { name: 'Own', shared: true });

    const { licence, products } = await download(boris);

    expect(licence).toBe('https://opendatacommons.org/licenses/odbl/1-0/');
    const { servings, ...nutrients } = PINDZHUR;
    expect(products).toEqual([
      {
        ...{ ...nutrients, nameBg: null, servings, otherNames: '' },
        ...{ barcode: BARCODE, changedByUser: false },
      },
      expect.objectContaining({ name: 'Shared', barcode: HALF_KNOWN, changedByUser: true }),
    ]);
    expect(JSON.stringify(products)).not.toContain(ana.userId);
  });

  it('should be empty without products', async () => {
    expect(await download(await start('ana'))).toMatchObject({ products: [], next: null });
  });

  it('should come in parts, with every product once', async () => {
    const ana = await start('ana');
    const values = { ...MEKITSA, isFromOpenFoodFacts: true };
    const all = createBarcodes(1001);
    await db.insert(foods).values(all.map((barcode) => ({ ...values, barcode })));

    const first = await download(ana);
    const rest = await download(ana, `?after=${first.next}`);

    expect(first.products.map(({ barcode }) => barcode)).toEqual(all.slice(0, 1000));
    expect(rest.products.map(({ barcode }) => barcode)).toEqual(all.slice(1000));
    expect(rest).toMatchObject({ licence: first.licence, next: null });
  });

  it.each(['', '380', "3800000000992'"])('should refuse to start after "%s"', async (after) => {
    const ana = await start('ana');

    const response = await ana.send('GET', `/api/foods/open-food-facts?after=${after}`);

    expect(response.status).toBe(400);
  });
});

describe('searching', () => {
  it('should show their products after our own, and still look for typos in ours', async () => {
    const ana = await start('ana');
    const values = { ...MEKITSA, isFromOpenFoodFacts: true };
    await db.insert(foods).values([
      { ...values, name: 'Banana', barcode: BARCODE },
      { ...values, name: 'Bananna', barcode: HALF_KNOWN },
    ]);

    const marks = (await search(ana, 'banana')).map(({ fromOpenFoodFacts }) => fromOpenFoodFacts);
    expect(marks[0]).toBe(false);
    expect(marks).toContain(true);

    const found = await search(ana, 'bananna');
    expect(found[0].name).toBe('Bananna');
    expect(found).toContainEqual(
      expect.objectContaining({ name: 'Banana', fromOpenFoodFacts: false }),
    );
  });

  it('should let only a few products come before our own foods', async () => {
    const ana = await start('ana');
    const values = { ...MEKITSA, name: 'Brocc', isFromOpenFoodFacts: true };
    await db.insert(foods).values(createBarcodes(40).map((barcode) => ({ ...values, barcode })));

    // Ours only start with it, or have it with a typo.
    for (const query of ['brocc', 'brocc mekitsa']) {
      const marks = (await search(ana, query)).map(({ fromOpenFoodFacts }) => fromOpenFoodFacts);

      expect(marks.indexOf(false)).toBe(10);
      expect(marks.slice(-15)).toEqual(Array(15).fill(true));
      expect(marks.filter(Boolean)).toHaveLength(25);
      await db
        .update(foods)
        .set({ name: 'Brocc Mekitsa' })
        .where(eq(foods.isFromOpenFoodFacts, true));
      await add(ana, { name: 'Broccoli mekitza' });
    }
  });

  it('should show many products with nearly the same name, and still all other foods', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const values = { ...MEKITSA, isFromOpenFoodFacts: true };
    const names = ['Milk', 'Milk 3%', 'Milk 3.6%', 'Fresh milk', 'Мляко Milk', 'Milk, Vereya'];
    const before = await search(ana, 'milk');
    await add(boris, { name: 'Milk of Boris', shared: true });
    await add(ana, { name: 'Milk of Ana' });
    await db.insert(foods).values(
      createBarcodes(60).map((barcode, index) => ({
        ...values,
        name: names[index % names.length],
        barcode,
      })),
    );

    const found = await search(ana, 'milk');

    const products = found.filter(({ fromOpenFoodFacts }) => fromOpenFoodFacts);
    expect(products).toHaveLength(25);
    // Shorter names first, in an order that does not change.
    expect(products.slice(0, 10).map(({ name }) => name)).toEqual(Array(10).fill('Milk'));
    expect(await search(ana, 'milk')).toEqual(found);
    expect(new Set(found.map(({ id }) => id)).size).toBe(found.length);
    const others = found.filter(({ fromOpenFoodFacts }) => !fromOpenFoodFacts);
    expect(others.map(({ name }) => name).sort()).toEqual(
      [...before.map(({ name }) => name), 'Milk of Ana', 'Milk of Boris'].sort(),
    );
    expect(found[0]).toEqual(before[0]);
    expect((await search(ana, 'milk vereya')).map(({ name }) => name)).toEqual(
      Array(10).fill('Milk, Vereya'),
    );
  });
});

describe('the database', () => {
  it.each([{ usdaId: 900_301 }, { isGeneric: true }, { isFromUsda: true }, { barcode: null }])(
    'should keep products from Open Food Facts apart from others, such as %j',
    async (other) => {
      const values = { ...MEKITSA, barcode: BARCODE, isFromOpenFoodFacts: true, ...other };

      await expect(db.insert(foods).values(values)).rejects.toThrow();
    },
  );
});

describe('an account that is deleted', () => {
  it('should leave the products for others', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const { food } = await scan(ana);
    const copy = await add(ana, { copyOf: food?.id });

    await ana.send('DELETE', `/api/account?userId=${ana.userId}`);

    expect((await scan(boris)).food?.id).toBe(food?.id);
    expect(await db.$count(foods, eq(foods.id, copy.id))).toBe(0);
    expect(await remove(boris, food?.id ?? '')).toBe(204);
    expect((await scan(boris)).food?.id).toBe(food?.id);
  });
});
