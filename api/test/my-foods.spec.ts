import { randomUUID } from 'node:crypto';
import {
  type EntriesResponse,
  type Entry,
  type Food,
  MAX_MY_FOODS,
  type MyFood,
  type MyFoodsResponse,
  type SearchFoodsResponse,
  type SearchMoreFoodsResponse,
  type SessionResponse,
} from '@calorie-tracker/shared';
import { eq, isNull, not } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createFakeUsda, createUsdaFood } from '../dev/fake-usda';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { entries, foods, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { loadGenericFoods, readGenericFoods } from '../src/foods/load-generic-foods';
import { readSite } from '../src/site';
import { createBrowser } from './browser';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const usda = createFakeUsda([createUsdaFood(900_101, 'Banitsa, frozen')]);
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), google.google, usda.usda);
const DAY = '2026-12-28';
const BANITSA = {
  name: 'Banitsa',
  calories: 290.5,
  protein: 9.25,
  carbs: 27,
  fat: 16,
  fibre: 0,
  sugar: null,
  saturatedFat: 7,
  salt: 1.31,
  servings: [{ name: 'slice', grams: 120 }],
};

type User = Awaited<ReturnType<typeof start>>;

async function start(name: string, consent = true) {
  const browser = createBrowser(app);
  await browser.signIn(google, { sub: name, email: `${name}@example.com` });
  const session = await browser.request('/api/session');
  const { userId } = (await session.json()) as SessionResponse;
  const send = (method: string, path: string, body?: object) =>
    browser.request(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  if (consent) {
    await send('POST', '/api/consent', { userId, storeHealthData: true, atLeast14: true });
  }
  return { userId, send };
}

function save(user: User, changes: object = {}, id: string = randomUUID()): Promise<Response> {
  return user.send('PUT', `/api/my-foods/${id}`, {
    userId: user.userId,
    basedOn: null,
    revision: randomUUID(),
    attempts: [],
    ...BANITSA,
    ...changes,
  });
}

async function add(user: User, changes: object = {}): Promise<MyFood> {
  const response = await save(user, changes);
  expect(response.status).toBe(200);
  return (await response.json()) as MyFood;
}

function edit(user: User, { id, ...food }: MyFood, changes: object): Promise<Response> {
  return save(user, { ...food, basedOn: food.revision, revision: randomUUID(), ...changes }, id);
}

async function remove(user: User, id: string, userId = user.userId): Promise<number> {
  return (await user.send('DELETE', `/api/my-foods/${id}?userId=${userId}`)).status;
}

async function list(user: User): Promise<readonly MyFood[]> {
  const response = await user.send('GET', '/api/my-foods');
  expect(response.status).toBe(200);
  return ((await response.json()) as MyFoodsResponse).foods;
}

async function search(user: User, query: string): Promise<readonly Food[]> {
  const response = await user.send('POST', '/api/foods/search', { query });
  return ((await response.json()) as SearchFoodsResponse).foods;
}

async function searchNames(user: User, query: string): Promise<string[]> {
  return (await search(user, query)).map(({ name }) => name);
}

function log(user: User, foodId: string, changes: object = {}, id: string = randomUUID()) {
  return user.send('PUT', `/api/entries/${id}`, {
    userId: user.userId,
    day: DAY,
    meal: 'lunch',
    foodId,
    amount: 2,
    serving: 'slice',
    ...changes,
  });
}

async function readDiary(user: User, day = DAY): Promise<readonly Entry[]> {
  const response = await user.send('GET', `/api/entries?day=${day}`);
  return ((await response.json()) as EntriesResponse).entries;
}

beforeEach(async () => {
  await db.delete(users);
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DAY}T12:00:00Z`) });
});

afterEach(() => vi.useRealTimers());

afterAll(async () => {
  await db.delete(users);
  await db.$client.end();
});

describe('adding a food', () => {
  it('should store it as entered, with unknown nutrients apart from 0', async () => {
    const ana = await start('ana');
    const [id, revision] = [randomUUID(), randomUUID()];

    const response = await save(ana, { revision }, id);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id, revision, ...BANITSA });
    expect(await list(ana)).toEqual([{ id, revision, ...BANITSA }]);
  });

  it('should list the foods by name', async () => {
    const ana = await start('ana');
    for (const name of ['pear jam', 'Banitsa', 'Oat bar', 'apple pie']) {
      await add(ana, { name });
    }

    expect((await list(ana)).map(({ name }) => name)).toEqual([
      'apple pie',
      'Banitsa',
      'Oat bar',
      'pear jam',
    ]);
  });

  it('should add one food when it is sent several times, also at once', async () => {
    const ana = await start('ana');
    const [id, revision] = [randomUUID(), randomUUID()];

    const responses = await Promise.all([1, 2, 3].map(() => save(ana, { revision }, id)));
    // The answer was lost, and the user corrected the food before the next attempt.
    const corrected = { revision: randomUUID(), attempts: [revision], calories: 300 };
    responses.push(await save(ana, corrected, id));

    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    expect(await list(ana)).toEqual([
      { id, revision: corrected.revision, ...BANITSA, calories: 300 },
    ]);
  });

  it.each([
    [{ name: ' ' }],
    [{ name: undefined }],
    [{ name: 'a'.repeat(101) }],
    [{ name: 'Bani\u0000tsa' }],
    [{ calories: null }],
    [{ calories: -1 }],
    [{ calories: 1e9 }],
    [{ protein: '9' }],
    [{ protein: 60, carbs: 30, fat: 11 }],
    [{ sugar: 27.5 }],
    [{ saturatedFat: 16.1 }],
    [{ salt: undefined }],
    [{ servings: [{ name: 'slice', grams: 0 }] }],
    [{ servings: 'slice' }],
    [{ revision: undefined }],
    [{ revision: 'first' }],
    [{ basedOn: undefined }],
    [{ basedOn: 'first' }],
    [{ attempts: undefined }],
    [{ attempts: ['first'] }],
    [{ attempts: Array<string>(21).fill(randomUUID()) }],
  ])('should be refused with %j', async (wrong) => {
    const ana = await start('ana');

    const response = await save(ana, wrong);

    expect(response.status).toBe(400);
    expect(await list(ana)).toEqual([]);
  });

  it('should name the wrong fields without their values', async () => {
    const response = await save(await start('ana'), { name: 'Secret!'.repeat(20), sugar: 99 });

    expect(await response.json()).toEqual({ error: 'Not valid: name, sugar' });
  });

  it.each(['null', '[]', 'soup'])('should be refused with the body %s', async (body) => {
    const browser = createBrowser(app);
    await start('ana');
    await browser.signIn(google, { sub: 'ana', email: 'ana@example.com' });

    const path = `/api/my-foods/${randomUUID()}`;
    expect((await browser.request(path, { method: 'PUT', body })).status).toBe(400);
  });

  it('should stop at the limit, also at the same time, while foods can still be edited', async () => {
    const ana = await start('ana');
    const filler = { ...BANITSA, name: 'Filler', ownerId: ana.userId };
    await db.insert(foods).values(Array<typeof filler>(MAX_MY_FOODS - 2).fill(filler));

    const responses = await Promise.all([1, 2, 3, 4].map(() => save(ana)));

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 200, 422, 422]);
    expect(await list(ana)).toHaveLength(MAX_MY_FOODS);
    const food = (await list(ana)).find(({ name }) => name === 'Banitsa') as MyFood;
    expect((await edit(ana, food, { calories: 300 })).status).toBe(200);
    expect((await save(await start('boris'))).status).toBe(200);
    await remove(ana, food.id);
    expect((await save(ana)).status).toBe(200);
  });
});

describe('searching', () => {
  it.each(['banitsa', 'BANITSAS', 'banits', 'bantisa', 'banitza'])(
    "should find the user's own food with %s",
    async (query) => {
      const ana = await start('ana');
      const { id } = await add(ana);

      const [found] = await search(ana, query);

      expect(found).toEqual({ id, ...BANITSA });
    },
  );

  it.each([
    ['Crème brûlée', 'creme brulee'],
    ['Crème brûlée', 'crème'],
    ['БАНИЦА със сирене', 'баница'],
    ['Кисел\u0438\u0306 сок', 'киселий'],
  ])('should find %s with %s', async (name, query) => {
    const ana = await start('ana');
    await add(ana, { name });

    expect(await searchNames(ana, query)).toContain(name.normalize('NFC'));
  });

  it('should rank it with the foods of everyone', async () => {
    const ana = await start('ana');
    const before = await searchNames(ana, 'rice');
    await add(ana, { name: 'Rice' });
    await add(ana, { name: 'Ricey snack' });
    await add(ana, { name: 'Duck with rice' });

    const names = await searchNames(ana, 'rice');

    expect(names[0]).toBe('Rice');
    expect(names.filter((name) => before.includes(name))).toEqual(
      before.filter((name) => names.includes(name)),
    );
    expect(names.indexOf('Duck with rice')).toBeGreaterThan(names.indexOf('White rice, cooked'));
    expect(names.indexOf('Ricey snack')).toBe(names.length - 1);
  });

  it('should rank a name with accents like one without', async () => {
    const ana = await start('ana');
    await add(ana, { name: 'Purée' });
    await add(ana, { name: 'Banitsa with puree' });

    expect((await searchNames(ana, 'puree'))[0]).toBe('Purée');
  });

  it('should use the food as it is after a change, and not after it was deleted', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    await edit(ana, food, { name: 'Cheese pie', calories: 300 });

    expect(await searchNames(ana, 'banitsa')).toEqual([]);
    expect((await search(ana, 'cheese pie'))[0]).toMatchObject({ id: food.id, calories: 300 });

    await remove(ana, food.id);
    expect(await searchNames(ana, 'cheese pie')).not.toContain('Cheese pie');
  });
});

describe('editing a food', () => {
  it('should replace all of it, and empty what is unknown', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    const changes = { name: 'Pie', fibre: null, sugar: 0, servings: [], revision: randomUUID() };

    expect((await edit(ana, food, changes)).status).toBe(200);

    expect(await list(ana)).toEqual([{ ...food, ...changes }]);
  });

  it('should be refused when another device changed the food since', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    await edit(ana, food, { calories: 300 });
    const before = await list(ana);

    expect((await edit(ana, food, { protein: 10 })).status).toBe(412);

    expect(await list(ana)).toEqual(before);
    expect((await edit(ana, before[0], { protein: 10 })).status).toBe(200);
  });

  it('should let only one of two devices win at the same time', async () => {
    const ana = await start('ana');
    const food = await add(ana);

    const responses = await Promise.all(
      [1, 2, 3].map((fat) => edit(ana, food, { fat, saturatedFat: 0 })),
    );

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 412, 412]);
  });

  it('should work again with changes after the answer was lost', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    const [lost, revision] = [randomUUID(), randomUUID()];
    await edit(ana, food, { revision: lost, calories: 300 });
    const [onOtherDevice] = await list(ana);

    const again = { revision, attempts: [lost], calories: 310 };
    expect((await edit(ana, food, again)).status).toBe(200);

    expect(await list(ana)).toMatchObject([{ revision, calories: 310 }]);
    expect((await edit(ana, onOtherDevice, { fat: 15 })).status).toBe(412);
  });

  it('should not bring back a food that was deleted', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    expect(await remove(ana, food.id)).toBe(204);
    expect(await remove(ana, food.id)).toBe(204);

    expect((await edit(ana, food, {})).status).toBe(404);
    expect(await list(ana)).toEqual([]);
  });
});

describe('the diary after a food was edited or deleted', () => {
  it('should stay the same: entries, copies and the last removed entry', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    const [entry, removed] = [randomUUID(), randomUUID()];
    await log(ana, food.id, {}, entry);
    await log(ana, food.id, { meal: 'dinner' }, removed);
    await ana.send('PUT', `/api/copies/${randomUUID()}`, {
      userId: ana.userId,
      from: { day: DAY, meal: null },
      to: { day: '2026-12-29', meal: null },
    });
    const before = await readDiary(ana);
    const copied = await readDiary(ana, '2026-12-29');
    expect(before[0]).toMatchObject({ name: 'Banitsa', grams: 240 });
    expect(before[0].nutrients).toMatchObject({ calories: 697.2, fibre: 0, sugar: null });
    await ana.send('DELETE', `/api/entries/${removed}?userId=${ana.userId}`);

    await edit(ana, food, { name: 'Pie', calories: 100, sugar: 1, servings: [] });
    expect(await readDiary(ana)).toEqual([before[0]]);
    expect(await readDiary(ana, '2026-12-29')).toEqual(copied);

    await remove(ana, food.id);
    await ana.send('POST', `/api/entries/${removed}/restore`, { userId: ana.userId });
    const withoutFood = (list: readonly Entry[]) => list.map((e) => ({ ...e, foodId: null }));
    expect(await readDiary(ana)).toEqual(withoutFood(before));
    expect(await readDiary(ana, '2026-12-29')).toEqual(withoutFood(copied));
  });

  it.each(['edited', 'deleted'])('should let the amount be changed when it was %s', async (how) => {
    const ana = await start('ana');
    const food = await add(ana);
    const id = randomUUID();
    await log(ana, food.id, {}, id);
    await (how === 'edited'
      ? edit(ana, food, { name: 'Pie', calories: 100, servings: [] })
      : remove(ana, food.id));

    const response = await ana.send('PATCH', `/api/entries/${id}`, {
      userId: ana.userId,
      meal: 'lunch',
      amount: 1,
      serving: 'slice',
    });

    expect(await response.json()).toMatchObject({
      name: 'Banitsa',
      grams: 120,
      nutrients: { calories: 348.6, sugar: null },
    });
  });

  it('should have the new values in an entry that is logged later', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    await edit(ana, food, { name: 'Pie', calories: 100 });

    const response = await log(ana, food.id);

    expect(await response.json()).toMatchObject({ name: 'Pie', nutrients: { calories: 240 } });
    await remove(ana, food.id);
    expect((await log(ana, food.id)).status).toBe(404);
  });
});

describe("another user's food", () => {
  it('should not be found, listed, logged, edited or deleted, also with its ID', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana);

    for (const query of ['banitsa', 'banitza', 'banits']) {
      expect(await searchNames(boris, query)).toEqual([]);
    }
    expect(await list(boris)).toEqual([]);
    expect((await log(boris, food.id)).status).toBe(404);
    expect((await edit(boris, food, { name: 'Mine' })).status).toBe(404);
    expect((await save(boris, { name: 'Mine', revision: food.revision }, food.id)).status).toBe(
      409,
    );
    expect(await remove(boris, food.id)).toBe(204);

    expect(await list(ana)).toEqual([food]);
    expect(await readDiary(boris)).toEqual([]);
  });

  it('should not show in the larger database, which shows its own food', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    await add(ana, {
      name: 'Banitsa, frozen',
      calories: 1,
      protein: 0,
      carbs: 0,
      fat: 0,
      saturatedFat: 0,
    });

    const response = await boris.send('POST', '/api/foods/search-more', { query: 'banitsa' });

    const found = ((await response.json()) as SearchMoreFoodsResponse).foods;
    expect(found).toHaveLength(1);
    expect(found[0].calories).not.toBe(1);
  });

  it('should not change what others find when it matches without a typo', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const before = await searchNames(boris, 'bananna');
    expect(before).toContain('Banana');
    await add(ana, { name: 'Bananna' });

    expect(await searchNames(boris, 'bananna')).toEqual(before);
    expect(await searchNames(ana, 'bananna')).toEqual(['Bananna']);
  });

  it('should not be changed by naming that user, or from a tab that shows them', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana);

    expect((await save(boris, { userId: ana.userId })).status).toBe(409);
    expect((await save(boris, { userId: undefined })).status).toBe(409);
    expect((await edit(boris, food, { userId: ana.userId })).status).toBe(409);
    expect(await remove(boris, food.id, ana.userId)).toBe(409);
    expect(await list(ana)).toEqual([food]);
    expect(await list(boris)).toEqual([]);
  });

  it("should not be a food of everyone's list, which nobody can edit or delete", async () => {
    const ana = await start('ana');
    const [banana] = await db.select().from(foods).where(eq(foods.name, 'Banana'));

    expect((await save(ana, {}, banana.id)).status).toBe(409);
    expect((await save(ana, { basedOn: randomUUID() }, banana.id)).status).toBe(404);
    expect(await remove(ana, banana.id)).toBe(204);

    expect(await db.select().from(foods).where(eq(foods.id, banana.id))).toEqual([banana]);
  });

  it('should stay when a user deletes their account, and their own should go', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const [mine, theirs] = [await add(ana), await add(boris)];
    await log(ana, mine.id);
    await log(boris, theirs.id);
    const everyones = await db.$count(foods, isNull(foods.ownerId));

    await ana.send('DELETE', `/api/account?userId=${ana.userId}`);

    expect(await db.$count(foods, eq(foods.id, mine.id))).toBe(0);
    expect(await list(boris)).toEqual([theirs]);
    expect(await db.$count(entries)).toBe(1);
    expect(await db.$count(foods, isNull(foods.ownerId))).toBe(everyones);
    expect(await list(await start('ana'))).toEqual([]);
  });

  it('should need a session and consent', async () => {
    const newcomer = await start('vera', false);
    const visitor = createBrowser(app);
    const path = `/api/my-foods/${randomUUID()}`;

    expect((await newcomer.send('GET', '/api/my-foods')).status).toBe(403);
    expect((await save(newcomer)).status).toBe(403);
    expect(await remove(newcomer, randomUUID())).toBe(403);
    expect((await visitor.request('/api/my-foods')).status).toBe(401);
    expect((await visitor.request(path, { method: 'PUT', body: '{}' })).status).toBe(401);
    expect((await visitor.request(path, { method: 'DELETE' })).status).toBe(401);
  });
});

describe('a deploy', () => {
  it("should not touch users' foods when it loads the generic foods", async () => {
    const ana = await start('ana');
    const generic = await readGenericFoods();
    await add(ana, { name: generic[0].name });
    await add(ana);
    const read = () =>
      db
        .select()
        .from(foods)
        .where(not(isNull(foods.ownerId)))
        .orderBy(foods.id);
    const before = await read();

    await loadGenericFoods(db);
    await loadGenericFoods(db, generic.slice(1));
    await loadGenericFoods(db);

    expect(before).toHaveLength(2);
    expect(await read()).toEqual(before);
  });

  it.each([{ isGeneric: true }, { isFromUsda: true }, { usdaId: 900_102 }])(
    'should not find a user’s food with %j, because the database refuses it',
    async (mark) => {
      const ana = await start('ana');
      const { id } = await add(ana);

      await expect(db.update(foods).set(mark).where(eq(foods.id, id))).rejects.toThrow();
    },
  );
});
