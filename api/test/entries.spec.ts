import { randomUUID } from 'node:crypto';
import {
  type EntriesResponse,
  type Entry,
  nutrientsForAmount,
  type SessionResponse,
} from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { entries, foods, removedEntries, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const ANA = { sub: '1001', email: 'ana@example.com' };
const BORIS = { sub: '1002', email: 'boris@example.com' };
const TODAY = '2026-12-28';
const SOUP = {
  name: 'Test soup',
  isFromUsda: true,
  calories: 89,
  protein: 1.09,
  carbs: 22.84,
  fat: 0.33,
  fibre: 2.6,
  sugar: null,
  saturatedFat: 0.112,
  salt: 0.003,
  servings: [
    { name: 'bowl', grams: 118 },
    { name: 'pot', grams: 853.5 },
  ],
};
const SOUP_IN_A_BOWL = {
  calories: 105.02,
  protein: 1.2862,
  carbs: 26.9512,
  fat: 0.3894,
  fibre: 3.068,
  sugar: null,
  saturatedFat: 0.13216,
  salt: 0.00354,
};

type Browser = ReturnType<typeof createBrowser>;

let soupId: string;

async function readUserId(browser: Browser): Promise<string> {
  return ((await (await browser.request('/api/session')).json()) as SessionResponse).userId;
}

function send(browser: Browser, method: string, path: string, body: unknown): Promise<Response> {
  return browser.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function start(account = ANA): Promise<Browser> {
  const browser = createBrowser(app);
  await browser.signIn(fake, account);
  await send(browser, 'POST', '/api/consent', {
    userId: await readUserId(browser),
    storeHealthData: true,
    atLeast14: true,
  });
  return browser;
}

async function log(browser: Browser, changes: object = {}, id: string = randomUUID()) {
  return send(browser, 'PUT', `/api/entries/${id}`, {
    userId: await readUserId(browser),
    day: TODAY,
    meal: 'breakfast',
    foodId: soupId,
    amount: 1,
    serving: 'bowl',
    ...changes,
  });
}

async function change(browser: Browser, id: string, changes: object): Promise<Response> {
  return send(browser, 'PATCH', `/api/entries/${id}`, {
    userId: await readUserId(browser),
    meal: 'breakfast',
    amount: 1,
    serving: 'bowl',
    ...changes,
  });
}

async function restore(browser: Browser, id: string, userId?: string): Promise<Response> {
  return send(browser, 'POST', `/api/entries/${id}/restore`, {
    userId: userId ?? (await readUserId(browser)),
  });
}

async function read(browser: Browser, day = TODAY): Promise<readonly Entry[]> {
  const response = await browser.request(`/api/entries?day=${day}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as EntriesResponse).entries;
}

async function remove(browser: Browser, id: string, userId?: string): Promise<number> {
  const query = `userId=${userId ?? (await readUserId(browser))}`;
  return (await browser.request(`/api/entries/${id}?${query}`, { method: 'DELETE' })).status;
}

beforeAll(async () => {
  [{ id: soupId }] = await db.insert(foods).values(SOUP).returning();
});

beforeEach(async () => {
  await db.delete(users);
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T12:00:00Z`) });
});

afterEach(() => vi.useRealTimers());

afterAll(async () => {
  await db.delete(foods).where(eq(foods.id, soupId));
  await db.$client.end();
});

describe('logging a food', () => {
  it('should add an entry with the nutrients in its amount', async () => {
    const browser = await start();
    const id = randomUUID();

    const response = await log(browser, {}, id);

    const entry = {
      id,
      meal: 'breakfast',
      foodId: soupId,
      savedMealId: null,
      isSavedMeal: false,
      whole: null,
      name: 'Test soup',
      nameBg: null,
      amount: 1,
      serving: 'bowl',
      grams: 118,
      servings: SOUP.servings,
      nutrients: SOUP_IN_A_BOWL,
    };
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(entry);
    expect(await read(browser)).toEqual([entry]);
  });

  it('should accept grams, and part of a serving', async () => {
    const browser = await start();
    await log(browser, { amount: 200.5, serving: null });
    await log(browser, { amount: 0.25, serving: 'pot' });

    expect(await read(browser)).toMatchObject([
      { amount: 200.5, serving: null, grams: 200.5, nutrients: { calories: 178.445 } },
      { amount: 0.25, serving: 'pot', grams: 213.4, nutrients: { calories: 189.926 } },
    ]);
  });

  it('should keep the entries of a day in the order they were added', async () => {
    const browser = await start();
    const meals = ['snacks', 'breakfast', 'dinner', 'lunch', 'breakfast'];
    for (const meal of meals) {
      await log(browser, { meal });
    }

    expect((await read(browser)).map(({ meal }) => meal)).toEqual(meals);
  });

  it('should ignore nutrients and a name sent with it', async () => {
    const browser = await start();
    await log(browser, { name: 'Water', grams: 1, calories: 0, nutrients: { calories: 0 } });

    expect(await read(browser)).toMatchObject([{ name: 'Test soup', nutrients: SOUP_IN_A_BOWL }]);
  });

  it('should keep the name, amount and nutrients when the food changes', async () => {
    const browser = await start();
    await log(browser);
    const before = await read(browser);
    try {
      await db
        .update(foods)
        .set({ name: 'Other soup', calories: 500, sugar: 9, servings: [] })
        .where(eq(foods.id, soupId));

      expect(await read(browser)).toEqual(before);
    } finally {
      await db.update(foods).set(SOUP).where(eq(foods.id, soupId));
    }
  });

  it('should keep the entry when the food is deleted', async () => {
    const browser = await start();
    const [{ id: foodId }] = await db.insert(foods).values(SOUP).returning();
    await log(browser, { foodId });

    await db.delete(foods).where(eq(foods.id, foodId));

    expect(await read(browser)).toMatchObject([
      { name: 'Test soup', foodId: null, nutrients: SOUP_IN_A_BOWL },
    ]);
  });

  it('should add one entry when it is sent several times at once', async () => {
    const browser = await start();
    const id = randomUUID();

    const responses = await Promise.all([1, 2, 3].map(() => log(browser, {}, id)));

    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(await read(browser)).toHaveLength(1);
  });

  it('should replace the entry when it is sent again with changes', async () => {
    const browser = await start();
    const id = randomUUID();
    await log(browser, {}, id);
    await log(browser, { day: '2026-12-29', meal: 'lunch', amount: 50, serving: null }, id);

    expect(await read(browser)).toEqual([]);
    expect(await read(browser, '2026-12-29')).toMatchObject([
      { id, meal: 'lunch', amount: 50, serving: null, grams: 50, nutrients: { calories: 44.5 } },
    ]);
  });

  it.each([
    ['2025-12-27', 400],
    ['2025-12-28', 200],
    ['2026-12-27', 200],
    ['2027-12-29', 200],
    ['2027-12-30', 400],
  ])('should answer for %s with %s', async (day, status) => {
    const browser = await start();

    expect((await log(browser, { day })).status).toBe(status);

    expect(await read(browser, day)).toHaveLength(status === 200 ? 1 : 0);
  });

  it.each([
    [{ day: undefined }],
    [{ day: '2026-02-30' }],
    [{ day: '2026-12-28T12:00:00Z' }],
    [{ meal: undefined }],
    [{ meal: 'brunch' }],
    [{ foodId: undefined }],
    [{ foodId: 5 }],
    [{ foodId: 'soup' }],
    [{ amount: undefined }],
    [{ amount: '1' }],
    [{ amount: 0 }],
    [{ amount: 1.125 }],
    [{ amount: 101 }],
    [{ amount: 6, serving: 'pot' }],
    [{ amount: 5000.1, serving: null }],
    [{ serving: undefined }],
    [{ serving: 'slice' }],
  ])('should be refused with %j', async (wrong) => {
    const browser = await start();

    expect((await log(browser, wrong)).status).toBe(400);

    expect(await db.$count(entries)).toBe(0);
  });

  it('should be refused for a food that does not exist', async () => {
    expect((await log(await start(), { foodId: randomUUID() })).status).toBe(404);
  });

  it('should be refused for a food that no search finds anymore', async () => {
    const browser = await start();
    try {
      await db.update(foods).set({ isFromUsda: false }).where(eq(foods.id, soupId));

      expect((await log(browser)).status).toBe(404);
    } finally {
      await db.update(foods).set(SOUP).where(eq(foods.id, soupId));
    }
  });

  it('should be refused with an ID that is not a UUID', async () => {
    const browser = await start();

    expect((await log(browser, {}, 'first')).status).toBe(400);
    expect(await remove(browser, 'first')).toBe(400);
  });

  it.each(['null', '[]', 'soup'])('should be refused with the body %s', async (body) => {
    const browser = await start();

    const path = `/api/entries/${randomUUID()}`;

    expect((await browser.request(path, { method: 'PUT', body })).status).toBe(400);
    expect((await browser.request(path, { method: 'PATCH', body })).status).toBe(400);
  });

  it.each(['', '?day=', '?day=today', '?day=2026-02-30'])(
    'should not be read with the query "%s"',
    async (query) => {
      expect((await (await start()).request(`/api/entries${query}`)).status).toBe(400);
    },
  );
});

describe('changing an entry', () => {
  it('should scale its nutrients, change its meal and keep its place', async () => {
    const browser = await start();
    const [first, second] = [randomUUID(), randomUUID()];
    await log(browser, {}, first);
    await log(browser, {}, second);

    const response = await change(browser, first, { meal: 'lunch', amount: 200.5, serving: null });

    const changed = {
      id: first,
      meal: 'lunch',
      foodId: soupId,
      name: 'Test soup',
      amount: 200.5,
      serving: null,
      grams: 200.5,
      servings: SOUP.servings,
      nutrients: { calories: 178.445, fibre: 5.213, sugar: null, salt: 0.006015 },
    };
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject(changed);
    expect(await read(browser)).toMatchObject([changed, { id: second, meal: 'breakfast' }]);
  });

  it('should not add up rounding errors', async () => {
    const browser = await start();
    const id = randomUUID();
    await log(browser, {}, id);
    const before = await read(browser);

    for (const [amount, serving] of [
      [0.1, null],
      [33.3, null],
      [0.01, 'bowl'],
      [5.85, 'pot'],
      [0.33, 'pot'],
      [4999.9, null],
    ] as const) {
      const entry = (await (await change(browser, id, { amount, serving })).json()) as Entry;
      expect(entry.nutrients).toEqual(nutrientsForAmount(SOUP, entry.grams));
    }
    await change(browser, id, {});

    expect(await read(browser)).toEqual(before);
  });

  it('should use the food as it was when logged', async () => {
    const browser = await start();
    const id = randomUUID();
    await log(browser, {}, id);
    try {
      await db
        .update(foods)
        .set({ name: 'Other soup', calories: 500, sugar: 9, servings: [] })
        .where(eq(foods.id, soupId));
      await change(browser, id, { amount: 2 });

      expect(await read(browser)).toMatchObject([
        { name: 'Test soup', grams: 236, nutrients: { calories: 210.04, sugar: null } },
      ]);
    } finally {
      await db.update(foods).set(SOUP).where(eq(foods.id, soupId));
    }
  });

  it('should work after the food was deleted', async () => {
    const browser = await start();
    const [{ id: foodId }] = await db.insert(foods).values(SOUP).returning();
    const id = randomUUID();
    await log(browser, { foodId, amount: 100, serving: null }, id);
    await db.delete(foods).where(eq(foods.id, foodId));

    expect((await change(browser, id, { amount: 1, serving: 'bowl' })).status).toBe(200);

    expect(await read(browser)).toMatchObject([{ foodId: null, nutrients: SOUP_IN_A_BOWL }]);
  });

  it('should work when the day is more than a year ago', async () => {
    const browser = await start();
    const id = randomUUID();
    await log(browser, {}, id);
    vi.setSystemTime(new Date('2028-06-01T12:00:00Z'));
    const later = await start();

    expect((await change(later, id, { amount: 2 })).status).toBe(200);

    expect(await read(later)).toMatchObject([{ id, grams: 236 }]);
  });

  it('should know the serving of an entry stored by an earlier version', async () => {
    const browser = await start();
    const id = randomUUID();
    await log(browser, { amount: 0.33 }, id);
    await db.update(entries).set({ servings: null });

    expect(await read(browser)).toMatchObject([
      { grams: 38.9, servings: [{ name: 'bowl', grams: 117.8788 }] },
    ]);
    expect((await change(browser, id, { amount: 0.66 })).status).toBe(200);
    expect((await change(browser, id, { amount: 0.33 })).status).toBe(200);
    expect(await read(browser)).toMatchObject([
      { grams: 38.9, nutrients: nutrientsForAmount(SOUP, 38.9) },
    ]);
  });

  it.each([
    [{ meal: undefined }],
    [{ meal: 'brunch' }],
    [{ amount: undefined }],
    [{ amount: '1' }],
    [{ amount: 0 }],
    [{ amount: 6, serving: 'pot' }],
    [{ serving: undefined }],
    [{ serving: 'slice' }],
  ])('should be refused with %j', async (wrong) => {
    const browser = await start();
    const id = randomUUID();
    await log(browser, {}, id);
    const before = await read(browser);

    expect((await change(browser, id, wrong)).status).toBe(400);

    expect(await read(browser)).toEqual(before);
  });

  it('should be refused for an entry that does not exist, and with a wrong ID', async () => {
    const browser = await start();

    expect((await change(browser, randomUUID(), {})).status).toBe(404);
    expect((await change(browser, 'first', {})).status).toBe(400);
  });
});

describe('removing an entry', () => {
  it('should remove only that entry, also when repeated', async () => {
    const browser = await start();
    const [first, second] = [randomUUID(), randomUUID()];
    await log(browser, {}, first);
    await log(browser, {}, second);

    expect(await remove(browser, second)).toBe(204);
    expect(await remove(browser, second)).toBe(204);

    expect((await read(browser)).map(({ id }) => id)).toEqual([first]);
  });
});

describe('restoring an entry', () => {
  it('should bring it back as it was, in its place, also when repeated', async () => {
    const browser = await start();
    const [{ id: foodId }] = await db.insert(foods).values(SOUP).returning();
    const id = randomUUID();
    await log(browser);
    await log(browser, { foodId, meal: 'dinner', amount: 0.25, serving: 'pot' }, id);
    await log(browser);
    const before = await read(browser);

    await remove(browser, id);
    await remove(browser, id);
    // The food is not read again.
    await db.update(foods).set({ calories: 500 }).where(eq(foods.id, foodId));
    const response = await restore(browser, id);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(before[1]);
    expect((await restore(browser, id)).status).toBe(200);
    expect(await read(browser)).toEqual(before);
    expect(await db.$count(removedEntries)).toBe(0);

    await remove(browser, id);
    await db.delete(foods).where(eq(foods.id, foodId));
    await restore(browser, id);
    expect(await read(browser)).toEqual([before[0], { ...before[1], foodId: null }, before[2]]);
  });

  it('should keep only the last removed entry', async () => {
    const browser = await start();
    const [first, second] = [randomUUID(), randomUUID()];
    await log(browser, {}, first);
    await log(browser, {}, second);
    await remove(browser, first);
    await remove(browser, second);

    expect((await restore(browser, first)).status).toBe(404);
    expect((await restore(browser, second)).status).toBe(200);
    expect((await read(browser)).map(({ id }) => id)).toEqual([second]);
  });

  it('should be refused for an entry that does not exist, and with a wrong ID', async () => {
    const browser = await start();

    expect((await restore(browser, randomUUID())).status).toBe(404);
    expect((await restore(browser, 'first')).status).toBe(400);
  });
});

describe("another user's entries", () => {
  it('should not be read, replaced or removed', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    const id = randomUUID();
    await log(ana, {}, id);
    const before = await read(ana);

    expect(await read(boris)).toEqual([]);
    expect((await log(boris, { amount: 3 }, id)).status).toBe(409);
    expect((await change(boris, id, { amount: 3 })).status).toBe(404);
    expect((await restore(boris, id)).status).toBe(404);
    await remove(boris, id);

    expect(await read(ana)).toEqual(before);
    expect(await read(boris)).toEqual([]);
  });

  it('should not be restored, and only its owner can still do so', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    const [id, borisId] = [randomUUID(), randomUUID()];
    await log(ana, {}, id);
    await log(boris, {}, borisId);
    await remove(ana, id);
    await remove(boris, borisId);

    expect((await restore(boris, id)).status).toBe(404);
    expect((await restore(boris, id, await readUserId(ana))).status).toBe(409);
    expect(await read(boris)).toEqual([]);

    expect((await restore(ana, id)).status).toBe(200);
    expect(await read(ana)).toHaveLength(1);
  });

  it('should not be added or removed by naming that user, or from a tab that shows them', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    const [id, anaId] = [randomUUID(), await readUserId(ana)];
    await log(ana, {}, id);

    expect((await log(boris, { userId: anaId })).status).toBe(409);
    expect((await log(boris, { userId: undefined })).status).toBe(409);
    expect((await change(boris, id, { userId: anaId })).status).toBe(409);
    expect((await change(boris, id, { userId: undefined })).status).toBe(409);
    expect(await remove(boris, id, anaId)).toBe(409);

    expect(await read(ana)).toHaveLength(1);
    expect(await read(boris)).toEqual([]);
  });

  it('should stay when a user removes their account, and their own should go', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    const removed = randomUUID();
    await log(ana, {}, removed);
    await remove(ana, removed);
    await log(ana);
    await log(boris);

    await ana.request(`/api/account?userId=${await readUserId(ana)}`, { method: 'DELETE' });

    expect(await db.$count(entries)).toBe(1);
    expect(await db.$count(removedEntries)).toBe(0);
    expect(await read(boris)).toHaveLength(1);
    expect(await read(await start(ANA))).toEqual([]);
  });

  it('should not be read, added, changed, removed or restored without a session', async () => {
    const visitor = createBrowser(app);
    const path = `/api/entries/${randomUUID()}`;

    expect((await visitor.request(`/api/entries?day=${TODAY}`)).status).toBe(401);
    expect((await send(visitor, 'PUT', path, {})).status).toBe(401);
    expect((await send(visitor, 'PATCH', path, {})).status).toBe(401);
    expect((await visitor.request(path, { method: 'DELETE' })).status).toBe(401);
    expect((await send(visitor, 'POST', `${path}/restore`, {})).status).toBe(401);
  });
});
