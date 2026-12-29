import { randomUUID } from 'node:crypto';
import {
  type DescribeFoodsResponse,
  fitAmount,
  type LastAmountResponse,
  MAX_DESCRIBED_FOODS,
  MAX_DESCRIPTION_LENGTH,
} from '@calorie-tracker/shared';
import { count, or } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { entries, foods, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import {
  add,
  MEKITSA,
  createBarcodes,
  createStart,
  DAY,
  edit,
  log,
  readDiary,
  search,
  type User,
} from './food-users';
import { create, pick } from './saved-meal-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const start = createStart(createApp(db, readSite({ SITE_OPEN: 'true' }), google.google), google);

async function removeFoods(): Promise<void> {
  await db.delete(users);
  await db.delete(foods).where(or(foods.isShared, foods.isFromOpenFoodFacts));
}

function send(user: User, body: object | undefined): Promise<Response> {
  return user.send('POST', '/api/foods/describe', body);
}

async function describeFoods(user: User, text: string) {
  const response = await send(user, { text });
  expect(response.status).toBe(200);
  return ((await response.json()) as DescribeFoodsResponse).parts;
}

/** Writes each part as its amount and the name of its food. */
async function read(user: User, text: string) {
  return (await describeFoods(user, text)).map(({ food, savedMeal, amount, lastAmount }) => {
    const { amount: count, serving } = fitAmount(amount, food?.servings ?? [], lastAmount);
    return food ? `${count} ${serving ?? 'g'} ${food.name}` : (savedMeal?.name ?? null);
  });
}

async function readLastAmount(user: User, foodId: string) {
  const response = await user.send('GET', `/api/foods/${foodId}/last-amount`);
  expect(response.status).toBe(200);
  return ((await response.json()) as LastAmountResponse).lastAmount;
}

async function addProducts(names: readonly string[]): Promise<void> {
  const barcodes = createBarcodes(names.length);
  await db.insert(foods).values(
    names.map((name, index) => ({
      ...MEKITSA,
      name,
      barcode: barcodes[index],
      isFromOpenFoodFacts: true,
    })),
  );
}

beforeEach(async () => {
  await removeFoods();
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DAY}T12:00:00Z`) });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await removeFoods();
  await db.$client.end();
});

describe('describing foods', () => {
  it('should match each part with the food that comes first in the search', async () => {
    const ana = await start('ana');

    const parts = await describeFoods(ana, '200g chicken breast and two eggs');

    expect(parts).toMatchObject([
      { text: '200g chicken breast', name: 'chicken breast', amount: { amount: 200, unit: 'g' } },
      { text: 'two eggs', name: 'eggs', amount: { amount: 2, unit: null } },
    ]);
    expect(parts.map(({ state }) => state)).toEqual(['found', 'found']);
    for (const { name, food, lastAmount } of parts) {
      expect(food).toEqual((await search(ana, name))[0]);
      expect(lastAmount).toBeNull();
    }
  });

  it.each([
    ['half a cup of rice, 1,5 kg potatoes', ['0.5 cup Brown rice, cooked', '1500 g Potato, baked']],
    ['mac and cheese with a banana', ['100 g Macaroni and cheese', '1 medium Banana']],
    ['200g mac & cheese', ['200 g Macaroni and cheese']],
    ['250 ml 2% milk', ['254.2 g Milk, 2% fat']],
    ['two slices of bread', [expect.stringMatching(/^2 .*slice .*bread$/i)]],
    ['bananna\nbrocoli', ['100 g Banana', '100 g Broccoli, cooked']],
    ['egg, qwxz, , toast', ['100 g Egg, boiled', null, expect.any(String)]],
    ['200 g', [null]],
    ['', []],
    [
      'баница със сирене и 2 филии бял хляб',
      ['100 g Banitsa with white cheese', '2 slice White bread'],
    ],
    ['чаша червено вино, 2 парчета пица със сирене', ['1 glass Red wine', '2 slice Pizza, cheese']],
    ['200 г банани and two bananas', ['200 g Banana', '2 medium Banana']],
    ['250 мл прясно мляко с 2% масленост', ['254.2 g Milk, 2% fat']],
  ])('should read %j', async (text, expected) => {
    expect(await read(await start('ana'), text)).toEqual(expected);
  });

  it('should return every part, also without a match and above the limit', async () => {
    const ana = await start('ana');
    const text = ['qwxz', ...Array.from({ length: MAX_DESCRIBED_FOODS }, () => 'egg')].join(',');

    const parts = await describeFoods(ana, text);

    expect(parts).toHaveLength(MAX_DESCRIBED_FOODS + 1);
    expect(parts[0]).toMatchObject({ text: 'qwxz', state: 'unknown', food: null });
    expect(parts[1]).toMatchObject({ state: 'found', food: { name: 'Egg, boiled' } });
    expect(parts.at(-1)).toMatchObject({ text: 'egg', state: 'skipped', food: null });
  });

  it('should need few requests to the database, however many parts there are', async () => {
    const ana = await start('ana');
    const text = Array.from({ length: 25 }, (_, index) => `${index} qwxz${index} and egg`).join();
    const query = vi.spyOn(db.$client, 'query');

    await describeFoods(ana, text);

    // The session, the saved meals, the known names, two searches and the last amounts.
    expect(query.mock.calls.length).toBeLessThanOrEqual(6);
  });

  it('should prefer foods that the user logged, with the last amount', async () => {
    const ana = await start('ana');
    const fried = (await search(ana, 'egg fried'))[0];
    await log(ana, fried.id, { amount: 3, serving: 'large' });
    await log(ana, fried.id, { amount: 2, serving: 'large', day: '2026-12-01' });

    expect(await read(ana, 'egg, 100 g egg')).toEqual(['2 large Egg, fried', '100 g Egg, fried']);
    expect(await read(await start('boris'), 'egg')).toEqual(['100 g Egg, boiled']);
  });

  it('should only find foods that the user can see', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const own = await add(ana, { name: 'Kapama and pindjur' });
    const shared = await add(ana, { name: 'Tutmanik', shared: true });

    expect(await read(ana, 'kapama and pindjur')).toEqual(['100 g Kapama and pindjur']);
    expect(await read(boris, 'kapama and pindjur')).toEqual([null, null]);
    expect(await read(boris, 'tutmanik')).toEqual(['100 g Tutmanik']);

    const copy = await add(boris, { name: 'Tutmanik', copyOf: shared.id, calories: 300 });
    expect((await describeFoods(boris, 'tutmanik'))[0].food?.id).toBe(copy.id);
    expect((await describeFoods(ana, 'tutmanik'))[0].food?.id).toBe(shared.id);
    expect((await describeFoods(ana, 'kapama and pindjur'))[0].food?.id).toBe(own.id);
  });

  it('should not let foods of others change how a description is read', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana, { name: 'Egg and toast', shared: true });
    await add(ana, { name: '2 eggs', shared: true });
    await addProducts(['Rice and beans']);

    expect(await describeFoods(boris, 'egg and toast')).toHaveLength(2);
    expect(await describeFoods(boris, 'rice and beans')).toHaveLength(2);
    expect((await describeFoods(boris, '2 eggs'))[0].amount).toEqual({ amount: 2, unit: null });
    expect(await describeFoods(ana, 'egg and toast')).toHaveLength(1);

    await log(boris, food.id);
    expect(await describeFoods(boris, 'egg and toast')).toHaveLength(1);
  });

  it('should keep the number in a name', async () => {
    const ana = await start('ana');
    await addProducts(['7 Up', '7 Days croissant cocoa', '6 Fish fingers']);
    await add(ana, { name: '3 bean salad' });

    expect(await read(ana, '7 up, two 7 days croissants, 7 eggs, 3 bean salad')).toEqual([
      '100 g 7 Up',
      '2 slice 7 Days croissant cocoa',
      '7 large Egg, boiled',
      '100 g 3 bean salad',
    ]);
    expect(await read(ana, '6 fish fingers')).toEqual(['6 slice 6 Fish fingers']);
  });

  it('should not take two foods for one with similar words', async () => {
    const ana = await start('ana');
    const foods = [pick(await add(ana))];
    await create(ana, foods, { name: 'Ham cheese toast' });

    for (const text of [
      'two eggs and noodles',
      'rice and milk',
      'cream, cheese',
      'ham, cheese toast',
    ]) {
      expect(await describeFoods(ana, text)).toHaveLength(2);
    }
  });

  it('should find a food and a saved meal with a Bulgarian separator in the name', async () => {
    const ana = await start('ana');
    await add(ana, { name: 'Капама с ориз' });
    const toast = await create(ana, [pick(await add(ana))], { name: 'Тост с шунка и сирене' });

    const parts = await describeFoods(ana, '200 г капама с ориз и два тоста с шунка и сирене');

    expect(parts).toMatchObject([
      { food: { name: 'Капама с ориз' }, amount: { amount: 200, unit: 'g' } },
      { savedMeal: toast, amount: { amount: 2, unit: null } },
    ]);
  });

  it('should still read a request of an earlier version, which has a language', async () => {
    const response = await send(await start('ana'), { text: 'две яйца', language: 'en' });

    expect(await response.json()).toMatchObject({ parts: [{ name: 'яйца', state: 'found' }] });
  });

  it('should find a saved meal by its exact name', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const foods = [pick(await add(ana))];
    const toast = await create(ana, foods, { name: 'Ham and cheese toast' });
    const stew = await create(ana, foods, { name: 'Stew', portions: 2, cookedGrams: 400 });

    const text = 'two ham and cheese toasts, 200 g stew, 200 g ham and cheese toast, ham';
    const parts = await describeFoods(ana, text);

    expect(parts[0]).toMatchObject({ savedMeal: toast, food: null, amount: { amount: 2 } });
    expect(parts[1]).toMatchObject({ savedMeal: stew, food: null, state: 'found' });
    // It has no cooked weight.
    expect(parts[2]).toMatchObject({ savedMeal: null });
    expect(parts[3]).toMatchObject({ savedMeal: null });
    expect((await describeFoods(boris, text)).every(({ savedMeal }) => !savedMeal)).toBe(true);
  });

  it('should store nothing', async () => {
    const ana = await start('ana');
    const [{ before }] = await db.select({ before: count() }).from(foods);

    await describeFoods(ana, '200g chicken breast and two eggs');

    expect(await readDiary(ana)).toEqual([]);
    expect(await db.select().from(entries)).toEqual([]);
    expect(await db.select({ before: count() }).from(foods)).toEqual([{ before }]);
  });

  it('should answer texts that are as long as possible', async () => {
    const ana = await start('ana');

    for (const text of ['a', 'a,', 'e and ', '7 up,', "'", '%_\\', '\u0301', '😀,', 'ab cd,']) {
      const long = text.repeat(MAX_DESCRIPTION_LENGTH).slice(0, MAX_DESCRIPTION_LENGTH);
      expect((await send(ana, { text: long })).status).toBe(200);
    }
  });

  it.each([{ text: 'a'.repeat(MAX_DESCRIPTION_LENGTH + 1) }, { text: ['egg'] }, {}, undefined])(
    'should refuse %j',
    async (body) => {
      expect((await send(await start('ana'), body)).status).toBe(400);
    },
  );

  it('should need a session and consent', async () => {
    const body = { text: 'egg' };
    const response = await createApp(db, readSite({ SITE_OPEN: 'true' })).request(
      '/api/foods/describe',
      { method: 'POST', body: JSON.stringify(body) },
    );

    expect(response.status).toBeGreaterThanOrEqual(401);
    expect(response.status).toBeLessThanOrEqual(403);
    expect((await send(await start('ana', false), body)).status).toBe(403);
  });

  it('should not log the text when it fails', async () => {
    const ana = await start('ana');
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const query = db.$client.query.bind(db.$client) as (...args: unknown[]) => void;
    const fail = (config: { text: string }, values: unknown[]) =>
      config.text.includes('jsonb_to_recordset')
        ? query('SELECT $1::int', values.slice(0, 1))
        : query(config, values);
    vi.spyOn(db.$client, 'query').mockImplementation(fail as () => void);

    expect((await send(ana, { text: '7 zucchini, egg' })).status).toBe(500);

    const text = JSON.stringify(logged.mock.calls);
    expect(text).toContain('jsonb_to_recordset');
    expect(text).not.toMatch(/zucchini|egg/i);
  });
});

describe('the last amount of a food', () => {
  it('should be one that the food can be logged with now', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    expect(await readLastAmount(ana, food.id)).toBeNull();
    await log(ana, food.id, { amount: 1 });
    await log(ana, food.id, { amount: 2 });
    expect(await readLastAmount(ana, food.id)).toEqual({ amount: 2, serving: 'slice', grams: 240 });

    await edit(ana, food, { servings: [] });

    expect(await readLastAmount(ana, food.id)).toEqual({ amount: 240, serving: null, grams: 240 });
  });

  it("should be the user's own, also for a corrected copy", async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana, { shared: true });
    await log(ana, food.id, { amount: 5 });
    expect(await readLastAmount(boris, food.id)).toBeNull();
    await log(boris, food.id, { amount: 3 });
    const copy = await add(boris, { copyOf: food.id });

    expect(await readLastAmount(boris, copy.id)).toMatchObject({ amount: 3 });
    expect(await readLastAmount(ana, copy.id)).toBeNull();
  });

  it('should refuse something that is not an ID', async () => {
    const ana = await start('ana');

    expect((await ana.send('GET', '/api/foods/egg/last-amount')).status).toBe(400);
    expect(await readLastAmount(ana, randomUUID())).toBeNull();
  });
});
