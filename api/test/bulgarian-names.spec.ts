import { randomUUID } from 'node:crypto';
import type { Entry, FoundFood } from '@calorie-tracker/shared';
import { eq, or } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createProduct } from '../dev/fake-open-food-facts';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { entries, foods, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { importProducts } from '../src/foods/import-products';
import { readSite } from '../src/site';
import { add, createStart, findByBarcode, log, readDiary, search, type User } from './food-users';
import { create, logged, logMeal, pick, readFromDiary, save as saveMeal } from './saved-meal-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const start = createStart(
  createApp(db, readSite({ SITE_OPEN: 'true' }), google.google, undefined, undefined),
  google,
);
const BARCODE = '3800123456787';
const NAMES = { name: 'Banana', nameBg: 'Банан' };
const MEDIUM = { name: 'medium', grams: 118, bg: { one: 'среден', many: 'средни' } };

async function findBanana(user: User): Promise<FoundFood> {
  return (await search(user, 'banana'))[0];
}

async function logBanana(user: User, foodId: string, id?: string): Promise<Entry> {
  const response = await log(user, foodId, { serving: 'medium' }, id);
  expect(response.status).toBe(200);
  return (await response.json()) as Entry;
}

async function removeAll(): Promise<void> {
  await db.delete(users);
  await db.delete(foods).where(or(foods.isShared, foods.isFromOpenFoodFacts));
}

beforeEach(removeAll);

afterAll(async () => {
  await removeAll();
  await db.$client.end();
});

describe('an entry', () => {
  it('should keep both names of the food through a change, a removal and undo', async () => {
    const ana = await start('ana');
    const { id, foodId } = await logBanana(ana, (await findBanana(ana)).id);

    const body = { userId: ana.userId, meal: 'dinner', amount: 3, serving: 'medium' };
    const changed = await ana.send('PATCH', `/api/entries/${id}`, body);
    expect(await changed.json()).toMatchObject({ ...NAMES, foodId, amount: 3 });
    await ana.send('DELETE', `/api/entries/${id}?userId=${ana.userId}`);
    await ana.send('POST', `/api/entries/${id}/restore`, { userId: ana.userId });

    const [entry] = await readDiary(ana);
    expect(entry).toMatchObject({ ...NAMES, amount: 3 });
    expect(entry.servings).toContainEqual(MEDIUM);
  });

  it('should keep nothing of the entry that it replaces', async () => {
    const ana = await start('ana');
    const { id } = await logBanana(ana, (await findBanana(ana)).id);

    await log(ana, (await add(ana)).id, {}, id);

    expect(await readDiary(ana)).toMatchObject([{ id, name: 'Mekitsa', nameBg: null }]);
  });

  it('should not keep the Bulgarian name when the previous version of the API replaces it', async () => {
    const ana = await start('ana');
    const { id } = await logBanana(ana, (await findBanana(ana)).id);

    await db.update(entries).set({ name: 'Mekitsa' }).where(eq(entries.id, id));

    expect(await readDiary(ana)).toMatchObject([{ name: 'Mekitsa', nameBg: null }]);
  });

  it('should stay as it was logged before there were two names', async () => {
    const ana = await start('ana');
    const { id } = await logBanana(ana, (await findBanana(ana)).id);
    const servings = [{ name: 'medium', grams: 118 }];
    await db.update(entries).set({ nameBg: null, servings }).where(eq(entries.id, id));

    const body = { userId: ana.userId, meal: 'lunch', amount: 1, serving: 'medium' };
    expect((await ana.send('PATCH', `/api/entries/${id}`, body)).status).toBe(200);

    expect(await readDiary(ana)).toMatchObject([{ name: 'Banana', nameBg: null, servings }]);
  });
});

describe('a saved meal', () => {
  it('should have both names, also of foods from an earlier version of the app', async () => {
    const ana = await start('ana');
    const banana = await findBanana(ana);
    const sent = pick({ ...(await add(ana)), ...banana }, 1, 'medium');
    const servings = sent.servings.map(({ name, grams }) => ({ name, grams }));

    const breakfast = await create(ana, [{ ...sent, servings, nameBg: undefined }]);

    expect(breakfast.foods).toMatchObject([{ ...NAMES, serving: 'medium', grams: 118 }]);
    expect(breakfast.foods[0].servings).toContainEqual(MEDIUM);
    const { id } = await logged(ana, breakfast.id);
    const foodsInEntry = await ana.send('GET', `/api/entries/${id}/foods`);
    expect(await foodsInEntry.json()).toMatchObject({ foods: [NAMES] });
    expect(await readFromDiary(ana)).toMatchObject([NAMES]);
  });

  it('should keep both names of a food that is gone', async () => {
    const ana = await start('ana');
    const own = await add(ana);
    const gone = {
      ...pick(own),
      foodId: null,
      nameBg: 'Мекица',
      servings: [{ name: 'slice', grams: 120, bg: { one: 'парче', many: 'парчета' } }],
    };

    const breakfast = await create(ana, [gone]);

    expect(breakfast.foods).toEqual([gone]);
    expect((await logMeal(ana, breakfast.id)).status).toBe(200);
  });

  it.each([
    { nameBg: ' ' },
    { nameBg: 5 },
    { nameBg: 'а'.repeat(301) },
    { servings: [{ name: 'slice', grams: 120, bg: null }] },
    { servings: [{ name: 'slice', grams: 120, bg: { one: 'парче' } }] },
  ])('should be refused with %j', async (changes) => {
    const ana = await start('ana');
    const food = { ...pick(await add(ana)), foodId: null, ...changes };

    expect((await saveMeal(ana, [food], {}, randomUUID())).status).toBe(400);
  });
});

describe('a corrected copy', () => {
  it('should be found by the Bulgarian name that the food got later', async () => {
    const ana = await start('ana');
    const banana = await findBanana(ana);
    const named = eq(foods.id, banana.id);
    await db.update(foods).set({ nameBg: null }).where(named);
    const copy = await add(ana, { name: 'My fruit', copyOf: banana.id });
    await db.update(foods).set({ nameBg: 'Банан' }).where(named);

    expect((await search(ana, 'банан')).map(({ id }) => id)).toContain(copy.id);
  });
});

describe('a product', () => {
  const importOne = (names: Parameters<typeof createProduct>[1]) =>
    importProducts(db, [JSON.stringify(createProduct(BARCODE, names))]);

  it('should be found by the names in both languages', async () => {
    const ana = await start('ana');
    await importOne({ product_name: 'Зорбел', brands: 'Млекарна' });
    expect(await findByBarcode(ana, BARCODE)).toMatchObject({
      name: 'Зорбел, Млекарна',
      nameBg: null,
    });

    const both = { product_name_bg: 'Зорбел', product_name_en: 'Yellow Zorb' };
    expect(await importOne({ ...both, brands: 'Млекарна' })).toMatchObject({ updated: 1 });

    const names = { name: 'Yellow Zorb, Млекарна', nameBg: 'Зорбел, Млекарна' };
    expect(await search(ana, 'zorb')).toMatchObject([names]);
    expect(await search(ana, 'зорбела')).toMatchObject([names]);
    const list = await ana.send('GET', '/api/foods/open-food-facts');
    expect(await list.json()).toMatchObject({ products: [names] });
    expect(await importOne({ ...both, brands: 'Млекарна' })).toMatchObject({ unchanged: 1 });
  });
});
