import { randomUUID } from 'node:crypto';
import type {
  Entry,
  SearchFoodsResponse,
  SearchMoreFoodsResponse,
  SessionResponse,
} from '@calorie-tracker/shared';
import { eq, gt, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createFakeUsda, createUsdaFood, type FakeUsdaFaults } from '../dev/fake-usda';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { entries, foods, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { loadGenericFoods, readGenericFoods } from '../src/foods/load-generic-foods';
import { readUsda } from '../src/foods/usda';
import { MAX_USDA_LOOKUPS_PER_HOUR } from '../src/foods/save-usda-food';
import { readSite } from '../src/site';
import { createBrowser } from './browser';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const site = readSite({ SITE_OPEN: 'true' });
const DAY = '2026-12-28';
const BANANA_ID = 173944;
const PITAYA = createUsdaFood(900_001, 'Zorbfruit, raw', {
  otherNames: ['pitaya zorb'],
  nutrients: { 203: 0.36, 204: 0.14, 205: 15.2, 208: 57, 307: 1 },
  portions: [['1 cup', 180]],
});
const FOODS = [
  PITAYA,
  createUsdaFood(900_002, 'Zorbfruit without calories', { nutrients: { 203: 1, 204: 1, 205: 1 } }),
  createUsdaFood(900_003, 'Zorbfruits, dried'),
];
const OUR_IDS = FOODS.map(({ fdcId }) => Number(fdcId));

let faults: FakeUsdaFaults;
let fake: ReturnType<typeof createFakeUsda>;
let app: ReturnType<typeof createApp>;

type Browser = Awaited<ReturnType<typeof start>>;

function useFoods(list = FOODS): void {
  fake = createFakeUsda(list, faults);
  app = createApp(db, site, google.google, fake.usda);
}

async function start(name = 'ana', api = app, consent = true) {
  const browser = createBrowser(api);
  await browser.signIn(google, { sub: name, email: `${name}@example.com` });
  const session = await browser.request('/api/session');
  const { userId } = (await session.json()) as SessionResponse;
  const send = (method: string, path: string, body: object) =>
    browser.request(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  if (consent) {
    await send('POST', '/api/consent', { userId, storeHealthData: true, atLeast14: true });
  }
  return { userId, send };
}

function searchMore(browser: Browser, query: string): Promise<Response> {
  return browser.send('POST', '/api/foods/search-more', { query });
}

async function findMore(
  browser: Browser,
  query: string,
): Promise<SearchMoreFoodsResponse['foods']> {
  const response = await searchMore(browser, query);
  expect(response.status).toBe(200);
  return ((await response.json()) as SearchMoreFoodsResponse).foods;
}

async function findNames(browser: Browser, query: string): Promise<string[]> {
  const response = await browser.send('POST', '/api/foods/search', { query });
  return ((await response.json()) as SearchFoodsResponse).foods.map(({ name }) => name);
}

function log(browser: Browser, changes: object = {}, id: string = randomUUID()): Promise<Response> {
  return browser.send('PUT', `/api/entries/${id}`, {
    userId: browser.userId,
    day: DAY,
    meal: 'lunch',
    usdaId: 900_001,
    amount: 1,
    serving: 'cup',
    ...changes,
  });
}

function readSaved() {
  return db.select().from(foods).where(inArray(foods.usdaId, OUR_IDS));
}

beforeEach(async () => {
  await db.delete(users);
  await db.delete(foods).where(inArray(foods.usdaId, OUR_IDS));
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DAY}T12:00:00Z`) });
  faults = {};
  useFoods();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.delete(foods).where(inArray(foods.usdaId, OUR_IDS));
  await db.$client.end();
});

describe('searching more foods', () => {
  it('should return the foods of USDA that can be logged, and save none', async () => {
    const browser = await start();

    expect(await findMore(browser, 'zorbfruit')).toEqual([
      {
        usdaId: 900_001,
        name: 'Zorbfruit, raw',
        calories: 57,
        protein: 0.36,
        carbs: 15.2,
        fat: 0.14,
        fibre: null,
        sugar: null,
        saturatedFat: null,
        salt: 0.003,
        servings: [{ name: 'cup', grams: 180 }],
      },
      expect.objectContaining({ name: 'Zorbfruits, dried', servings: [] }),
    ]);
    expect(await readSaved()).toEqual([]);
  });

  it('should send only the words and the key, and neither in the address', async () => {
    await findMore(await start(), 'The "zorbfruit" -raw (description:');

    const [search] = fake.requests;
    expect(search.url).toBe('https://api.nal.usda.gov/fdc/v1/foods/search');
    expect(JSON.parse(search.init.body as string)).toEqual({
      query: '+zorbfruit +raw +description',
      dataType: ['SR Legacy', 'Survey (FNDDS)'],
      pageSize: 20,
    });
    expect(search.init.headers).toEqual({
      'Content-Type': 'application/json',
      'X-Api-Key': fake.usda.apiKey,
    });
    expect(search.init.redirect).toBe('manual');
  });

  it('should find a food by its other names', async () => {
    expect((await findMore(await start(), 'pitaya')).map(({ name }) => name)).toEqual([
      'Zorbfruit, raw',
    ]);
  });

  it('should leave out a food that our search would not find afterwards', async () => {
    const browser = await start();
    // USDA also looks in places that we don't save.
    vi.spyOn(fake.usda, 'fetch').mockImplementation((url) =>
      Promise.resolve(Response.json(url.endsWith('/search') ? { foods: FOODS } : FOODS)),
    );

    expect(await findMore(browser, 'dessert')).toEqual([]);
  });

  it('should show a food that we have as it is here, and first', async () => {
    useFoods([
      createUsdaFood(900_001, 'Bananas, raw, sliced'),
      createUsdaFood(BANANA_ID, 'Bananas, raw', { dataType: 'SR Legacy' }),
    ]);

    const [banana, ...others] = await findMore(await start(), 'bananas raw');

    expect(banana).toMatchObject({ usdaId: BANANA_ID, name: 'Banana', calories: 89 });
    expect(others).toHaveLength(1);
  });

  it('should not ask USDA without words', async () => {
    expect(await findMore(await start(), ' !? ')).toEqual([]);
    expect(fake.requests).toEqual([]);
  });

  it('should ask USDA once when it finds nothing', async () => {
    expect(await findMore(await start(), 'qwxz')).toEqual([]);
    expect(fake.requests).toHaveLength(1);
  });

  it.each([{ query: 'a'.repeat(101) }, { query: 5 }, {}])(
    'should be refused with %j',
    async (body) => {
      const browser = await start();
      expect((await browser.send('POST', '/api/foods/search-more', body)).status).toBe(400);
    },
  );

  it('should need a session and consent', async () => {
    const visitor = createBrowser(app);
    const init = { method: 'POST', body: '{"query":"zorbfruit"}' };
    expect((await visitor.request('/api/foods/search-more', init)).status).toBe(401);
    const newcomer = await start('boris', app, false);
    expect((await searchMore(newcomer, 'zorbfruit')).status).toBe(403);
    expect((await log(newcomer)).status).toBe(403);
    expect(fake.requests).toEqual([]);
  });
});

describe('logging a food from USDA', () => {
  it('should save it, so that the next search of every user finds it', async () => {
    const browser = await start();
    expect(await findNames(browser, 'zorbfruit')).toEqual([]);

    const response = await log(browser, { amount: 2 });

    expect(response.status).toBe(200);
    const [saved] = await readSaved();
    expect(await response.json()).toMatchObject({
      foodId: saved.id,
      name: 'Zorbfruit, raw',
      grams: 360,
      nutrients: { calories: 205.2, fibre: null },
    });
    expect(saved).toMatchObject({ isGeneric: false, isFromUsda: true, otherNames: 'pitaya zorb' });
    const boris = await start('boris');
    expect(await findNames(boris, 'zorbfruit')).toEqual(['Zorbfruit, raw']);
    expect(await findNames(boris, 'pitaya zorb')).toEqual(['Zorbfruit, raw']);
  });

  it('should take the nutrients from USDA, not from the app', async () => {
    const response = await log(await start(), { calories: 1, name: 'Mine', fat: 99 });

    expect(await response.json()).toMatchObject({
      name: 'Zorbfruit, raw',
      nutrients: { calories: 102.6 },
    });
    expect((await readSaved())[0]).toMatchObject({ calories: 57, fat: 0.14 });
  });

  it('should save it once for several users at the same time', async () => {
    const browsers = await Promise.all(
      ['ana', 'boris', 'vera', 'gosho'].map((name) => start(name)),
    );

    const responses = await Promise.all(browsers.map((browser) => log(browser)));

    const logged = (await Promise.all(responses.map((response) => response.json()))) as Entry[];
    const saved = await readSaved();
    expect(saved).toHaveLength(1);
    expect(logged.map(({ foodId }) => foodId)).toEqual(Array(4).fill(saved[0].id));
  });

  it('should add one entry for a repeated request, also when USDA is down by then', async () => {
    const browser = await start();
    const id = randomUUID();
    const responses = await Promise.all([log(browser, {}, id), log(browser, {}, id)]);
    faults.problem = 'down';
    responses.push(await log(browser, {}, id));

    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(await db.select().from(entries)).toHaveLength(1);
    expect(await readSaved()).toHaveLength(1);
  });

  it('should use a generic food that we have, without asking USDA', async () => {
    const [banana] = await db.select().from(foods).where(eq(foods.usdaId, BANANA_ID));

    const response = await log(await start(), { usdaId: BANANA_ID, serving: 'medium' });

    expect(await response.json()).toMatchObject({ foodId: banana.id, name: 'Banana' });
    expect(fake.requests).toEqual([]);
  });

  it('should bring back a food that was taken out of our list, with the same ID', async () => {
    const [old] = await db
      .insert(foods)
      .values({
        ...{ usdaId: 900_001, name: 'Old name', servings: [] },
        ...{ calories: 1, protein: 0, carbs: 0, fat: 0 },
      })
      .returning();

    const response = await log(await start());

    expect(await response.json()).toMatchObject({ foodId: old.id, name: 'Zorbfruit, raw' });
  });

  it('should keep the food and its ID through deploys, also on and off our list', async () => {
    const browser = await start();
    await log(browser);
    const [saved] = await readSaved();
    const list = await readGenericFoods();
    const curated = { ...list[0], usdaId: 900_001, name: 'Zorbfruit' };

    await loadGenericFoods(db);
    expect(await readSaved()).toEqual([saved]);
    await loadGenericFoods(db, [...list, curated]);
    expect(await readSaved()).toMatchObject([{ id: saved.id, name: 'Zorbfruit', isGeneric: true }]);
    await loadGenericFoods(db);

    expect(await readSaved()).toMatchObject([{ id: saved.id, isGeneric: false }]);
    expect(await findNames(browser, 'zorbfruit')).toEqual(['Zorbfruit']);
  });

  it('should save nothing when the amount or the ID of the entry is refused', async () => {
    const browser = await start();
    expect((await log(browser, { serving: 'bucket' })).status).toBe(400);
    const id = randomUUID();
    await log(await start('boris'), { usdaId: BANANA_ID, serving: null, amount: 100 }, id);
    expect((await log(browser, {}, id)).status).toBe(409);

    expect(await readSaved()).toEqual([]);
  });

  it.each([
    [900_002, 404],
    [900_009, 404],
    [0, 400],
    [-1, 400],
    [1.5, 400],
    [2 ** 31, 400],
    ['900001', 400],
    [null, 400],
  ])('should be refused for the ID %j', async (usdaId, status) => {
    expect((await log(await start(), { usdaId })).status).toBe(status);
    expect(await readSaved()).toEqual([]);
  });
});

describe('when USDA fails', () => {
  it.each([
    ['down', 502],
    ['nonsense', 502],
    ['over-limit', 429],
    ['refused', 503],
  ] as const)('should answer when it is %s', async (problem, status) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const browser = await start();
    faults.problem = problem;

    for (const response of [await searchMore(browser, 'zorbfruit'), await log(browser)]) {
      expect(response.status).toBe(status);
      expect(await response.text()).toBe('{"error":"USDA did not answer"}');
    }

    const logged = JSON.stringify(errors.mock.calls);
    expect(logged).toContain('usda_');
    expect(logged).not.toContain('zorbfruit');
    expect(logged).not.toContain(fake.usda.apiKey);
    expect(await findNames(browser, 'banana')).toContain('Banana');
  });

  it.each([
    ['a food that is empty', [null]],
    ['no list', { foods: 'none' }],
  ])('should answer 502 for %s', async (_, answer) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(fake.usda, 'fetch').mockImplementation(() => Promise.resolve(Response.json(answer)));
    const browser = await start();

    expect((await searchMore(browser, 'zorbfruit')).status).toBe(502);
  });

  it('should stop waiting after 10 seconds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const browser = await start();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => AbortSignal.abort());
    vi.spyOn(fake.usda, 'fetch').mockImplementation((_, { signal }) =>
      Promise.reject(signal?.reason as Error),
    );

    expect((await searchMore(browser, 'zorbfruit')).status).toBe(502);
    expect(timeout).toHaveBeenCalledExactlyOnceWith(10_000);
  });

  it('should be unavailable without a key, while our foods can be logged', async () => {
    const browser = await start('ana', createApp(db, site, google.google, readUsda({})));

    expect((await searchMore(browser, 'zorbfruit')).status).toBe(503);
    expect((await log(browser)).status).toBe(503);
    expect((await log(browser, { usdaId: BANANA_ID, serving: 'medium' })).status).toBe(200);
  });

  it.each([undefined, '', ' \n'])('should have no USDA with the key %j', (key) => {
    expect(readUsda({ USDA_API_KEY: key })).toBeUndefined();
  });
});

describe('the limit of each user', () => {
  it('should stop lookups for the rest of the hour, also at the same time', async () => {
    const browser = await start();
    const responses = await Promise.all(
      Array.from({ length: MAX_USDA_LOOKUPS_PER_HOUR + 5 }, () => searchMore(browser, 'qwxz')),
    );
    expect(responses.filter(({ status }) => status === 200)).toHaveLength(
      MAX_USDA_LOOKUPS_PER_HOUR,
    );
    expect(responses.filter(({ status }) => status === 429)).toHaveLength(5);
    expect((await log(browser)).status).toBe(429);
    expect(fake.requests).toHaveLength(MAX_USDA_LOOKUPS_PER_HOUR);

    expect((await searchMore(await start('boris'), 'qwxz')).status).toBe(200);
    vi.setSystemTime(new Date(`${DAY}T13:00:01Z`));
    expect((await searchMore(browser, 'qwxz')).status).toBe(200);
    expect(await db.select().from(users).where(gt(users.usdaLookups, 1))).toEqual([]);
  });

  it('should not count foods that we have', async () => {
    const browser = await start();
    await log(browser);
    await log(browser);

    const [ana] = await db.select().from(users).where(eq(users.id, browser.userId));
    expect(ana.usdaLookups).toBe(1);
  });
});
