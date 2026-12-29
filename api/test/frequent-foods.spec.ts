import { randomUUID } from 'node:crypto';
import type { Entry, FrequentFood, FrequentFoodsResponse } from '@calorie-tracker/shared';
import { and, eq, or } from 'drizzle-orm';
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
  remove,
  save,
  search,
  searchNames,
  type User,
} from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const start = createStart(createApp(db, readSite({ SITE_OPEN: 'true' }), google.google), google);

async function removeFoods(): Promise<void> {
  await db.delete(users);
  await db.delete(foods).where(or(foods.isShared, foods.isFromOpenFoodFacts));
}

async function readFrequent(user: User): Promise<readonly FrequentFood[]> {
  const response = await user.send('GET', '/api/foods/frequent');
  expect(response.status).toBe(200);
  return ((await response.json()) as FrequentFoodsResponse).foods;
}

async function readFrequentNames(user: User): Promise<string[]> {
  return (await readFrequent(user)).map(({ name }) => name);
}

async function readUsual(user: User) {
  return (await readFrequent(user))[0].usual;
}

async function findGeneric(name: string): Promise<string> {
  const [food] = await db
    .select()
    .from(foods)
    .where(and(eq(foods.name, name), foods.isGeneric));
  return food.id;
}

/** Logs amounts of a food in this order, all in the same unit. */
async function logAll(user: User, foodId: string, amounts: number[], changes: object = {}) {
  for (const amount of amounts) {
    expect((await log(user, foodId, { amount, ...changes })).status).toBe(200);
  }
}

function copyDay(user: User, id: string, day: string) {
  return user.send('PUT', `/api/copies/${id}`, {
    userId: user.userId,
    from: { day: DAY, meal: null },
    to: { day, meal: null },
  });
}

beforeEach(async () => {
  await removeFoods();
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DAY}T12:00:00Z`) });
});

afterEach(() => vi.useRealTimers());

afterAll(async () => {
  await removeFoods();
  await db.$client.end();
});

describe('the frequent foods', () => {
  it('should be empty for a new user', async () => {
    expect(await readFrequent(await start('ana'))).toEqual([]);
  });

  it('should need a session and consent', async () => {
    const { send } = await start('ana', false);
    expect((await send('GET', '/api/foods/frequent')).status).toBe(403);
    await send('DELETE', '/api/session');
    expect((await send('GET', '/api/foods/frequent')).status).toBe(401);
  });

  it('should be shown like found foods, with the usual amount', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    await logAll(ana, food.id, [2]);

    expect(await readFrequent(ana)).toEqual([
      {
        id: food.id,
        addedBy: 'me',
        barcode: null,
        fromOpenFoodFacts: false,
        nameBg: null,
        ...MEKITSA,
        usual: { amount: 2, serving: 'slice', grams: 240 },
      },
    ]);
  });

  it('should come from the own diary only', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const shared = await add(ana, { shared: true });
    await logAll(ana, shared.id, [1, 1]);
    expect(await readFrequent(boris)).toEqual([]);

    await logAll(boris, shared.id, [3]);

    expect((await readUsual(ana)).amount).toBe(1);
    expect((await readUsual(boris)).amount).toBe(3);
  });

  it('should be ordered by the days they were logged on, then by the last time', async () => {
    const ana = await start('ana');
    const [soup, tea, pie] = [
      await add(ana, { name: 'Soup' }),
      await add(ana, { name: 'Tea' }),
      await add(ana, { name: 'Pie' }),
    ];
    await logAll(ana, soup.id, [1], { day: '2026-12-26' });
    await logAll(ana, soup.id, [1], { day: '2026-12-27' });
    await logAll(ana, tea.id, [1, 1, 1, 1]);
    await logAll(ana, pie.id, [1]);

    expect(await readFrequentNames(ana)).toEqual(['Soup', 'Pie', 'Tea']);
  });

  it('should be at most 20', async () => {
    const ana = await start('ana');
    const { userId } = ana;
    const rows = await db
      .insert(foods)
      .values(
        Array.from({ length: 21 }, (_, i) => ({ ...MEKITSA, name: `Food ${i}`, ownerId: userId })),
      )
      .returning();
    for (const { id } of rows) {
      await logAll(ana, id, [1]);
    }

    const names = await readFrequentNames(ana);
    expect(names).toHaveLength(20);
    expect(names).not.toContain('Food 0');
  });

  it('should only count the latest 300 entries', async () => {
    const ana = await start('ana');
    const [old, current] = [await add(ana, { name: 'Old' }), await add(ana, { name: 'Current' })];
    await logAll(ana, old.id, [1], { day: '2026-12-01' });
    await logAll(ana, old.id, [1], { day: '2026-12-02' });
    const { name, calories, protein, carbs, fat } = MEKITSA;
    const row = {
      ...{ userId: ana.userId, day: DAY, meal: 'lunch' as const, foodId: current.id },
      ...{ name, amount: 1, serving: 'slice', grams: 120, calories, protein, carbs, fat },
    };
    await db
      .insert(entries)
      .values(Array.from({ length: 298 }, () => ({ ...row, id: randomUUID() })));
    expect(await readFrequentNames(ana)).toEqual(['Old', 'Current']);

    await logAll(ana, current.id, [1, 1]);

    expect(await readFrequentNames(ana)).toEqual(['Current']);
  });

  it('should count copied entries, but not after they were undone', async () => {
    const ana = await start('ana');
    const [soup, tea] = [await add(ana, { name: 'Soup' }), await add(ana, { name: 'Tea' })];
    await logAll(ana, soup.id, [1]);
    await logAll(ana, tea.id, [1], { day: '2026-12-27' });
    const copyId = randomUUID();
    await copyDay(ana, copyId, '2026-12-29');
    expect(await readFrequentNames(ana)).toEqual(['Soup', 'Tea']);

    await ana.send('DELETE', `/api/copies/${copyId}?userId=${ana.userId}`);

    expect(await readFrequentNames(ana)).toEqual(['Tea', 'Soup']);
  });

  it('should not count removed entries', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    const id = randomUUID();
    await log(ana, food.id, {}, id);

    await ana.send('DELETE', `/api/entries/${id}?userId=${ana.userId}`);

    expect(await readFrequent(ana)).toEqual([]);
  });

  it('should leave out deleted foods, and those that their owner does not share anymore', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const deleted = await add(ana, { name: 'Deleted', shared: true });
    const unshared = await add(ana, { name: 'Unshared', shared: true });
    const kept = await add(ana, { name: 'Kept', shared: true });
    for (const { id } of [deleted, unshared, kept]) {
      await logAll(boris, id, [1]);
      await logAll(ana, id, [1]);
    }

    await remove(ana, deleted.id);
    await edit(ana, unshared, { shared: false });

    expect(await readFrequentNames(boris)).toEqual(['Kept']);
    expect(await readFrequentNames(ana)).toEqual(['Kept', 'Unshared']);
  });

  it('should have a corrected copy in place of its original, with the entries of both', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const shared = await add(ana, { shared: true });
    const tea = await add(boris, { name: 'Tea' });
    await logAll(boris, shared.id, [2], { day: '2026-12-26' });
    await logAll(boris, tea.id, [1]);
    const copy = await add(boris, { name: 'My mekitsa', copyOf: shared.id });
    await logAll(boris, copy.id, [2], { day: '2026-12-27' });
    await logAll(ana, shared.id, [2]);

    expect(await readFrequent(boris)).toMatchObject([
      { id: copy.id, name: 'My mekitsa', usual: { amount: 2, serving: 'slice' } },
      { id: tea.id },
    ]);
    expect(await readFrequent(ana)).toMatchObject([{ id: shared.id }]);

    await remove(boris, copy.id);
    expect((await readFrequent(boris)).map(({ id }) => id)).toEqual([tea.id, shared.id]);
  });

  it('should be listed once with several corrected copies', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const shared = await add(ana, { shared: true });
    await logAll(boris, shared.id, [1]);
    await save(boris, { name: 'Copy', copyOf: shared.id });
    await save(boris, { name: 'Copy', copyOf: shared.id });

    expect(await readFrequentNames(boris)).toEqual(['Copy']);
  });
});

describe('the usual amount', () => {
  it('should be the one that was logged most, or else last', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    await logAll(ana, food.id, [1, 3]);
    expect((await readUsual(ana)).amount).toBe(3);
    await logAll(ana, food.id, [1, 2]);
    expect((await readUsual(ana)).amount).toBe(1);

    await logAll(ana, food.id, [150.5, 150.5, 150.5], { serving: null });

    expect(await readUsual(ana)).toEqual({ amount: 150.5, serving: null, grams: 150.5 });
  });

  it('should stay in servings when these weigh something else now', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    await logAll(ana, food.id, [2]);

    await edit(ana, food, { servings: [{ name: 'slice', grams: 100 }] });

    const usual = await readUsual(ana);
    expect(usual).toEqual({ amount: 2, serving: 'slice', grams: 200 });
    const added = (await (await log(ana, food.id, usual)).json()) as Entry;
    expect(added).toMatchObject(usual);
  });

  it('should be in grams when the food has no such serving anymore', async () => {
    const ana = await start('ana');
    const food = await add(ana);
    await logAll(ana, food.id, [2]);

    await edit(ana, food, { servings: [] });

    const usual = await readUsual(ana);
    expect(usual).toEqual({ amount: 240, serving: null, grams: 240 });
    expect((await log(ana, food.id, usual)).status).toBe(200);
  });
});

describe('searching for logged foods', () => {
  const LAST_RICE = 'Rice cakes';

  it('should put them first among foods that match as well', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const before = await searchNames(ana, 'rice');
    expect(before[0]).not.toBe(LAST_RICE);

    await logAll(ana, await findGeneric(LAST_RICE), [50], { serving: null });

    const after = await searchNames(ana, 'rice');
    expect(after[0]).toBe(LAST_RICE);
    expect(after.slice(1).slice(0, 5)).toEqual(before.filter((n) => n !== LAST_RICE).slice(0, 5));
    expect(await searchNames(boris, 'rice')).toEqual(before);
  });

  it('should not put them before foods that match more words exactly', async () => {
    const ana = await start('ana');
    const logged = await add(ana, { name: 'Whiteish ricecake' });
    await logAll(ana, logged.id, [1]);

    const names = await searchNames(ana, 'white ric');

    expect(names[0]).toBe('White rice, cooked');
    expect(names).toContain(logged.name);
  });

  it('should not put the start of a word before the whole word', async () => {
    const ana = await start('ana');
    await logAll(ana, await findGeneric('Peach'), [50], { serving: null });

    const names = await searchNames(ana, 'pea');

    expect(names[0]).toMatch(/^Peas/);
    expect(names.indexOf('Peach')).toBeGreaterThan(0);
  });

  it('should put logged foods of others before our own, but not new ones', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const shared = await add(ana, { name: 'Banana bread of Ana', shared: true });
    expect((await searchNames(boris, 'banana'))[0]).toBe('Banana');

    await logAll(boris, shared.id, [1]);

    expect((await searchNames(boris, 'banana')).slice(0, 2)).toEqual([shared.name, 'Banana']);
  });

  it('should find a logged product that would be after the limit', async () => {
    const ana = await start('ana');
    const barcodes = createBarcodes(40);
    const rows = await db
      .insert(foods)
      .values(
        barcodes.map((barcode, i) => ({
          ...MEKITSA,
          name: `Banana product ${String(i).padStart(2, '0')}`,
          barcode,
          isFromOpenFoodFacts: true,
        })),
      )
      .returning();
    const last = rows[39];
    expect(await searchNames(ana, 'banana')).not.toContain(last.name);

    await logAll(ana, last.id, [1]);

    const found = await search(ana, 'banana');
    expect(found[0]).toEqual(expect.objectContaining({ id: last.id, fromOpenFoodFacts: true }));
    expect(found[1].name).toBe('Banana');
    expect(found.filter(({ name }) => name.startsWith('Banana product'))).toHaveLength(26);
  });

  it('should put a corrected copy first when its original was logged', async () => {
    const ana = await start('ana');
    const rice = await findGeneric(LAST_RICE);
    await logAll(ana, rice, [50], { serving: null });
    await add(ana, { name: 'My rice cakes', copyOf: rice });

    expect((await searchNames(ana, 'rice'))[0]).toBe('My rice cakes');
  });

  it('should put them first among matches with a typo, too', async () => {
    const ana = await start('ana');
    await logAll(ana, await findGeneric('Broccoli, raw'), [50], { serving: null });

    expect((await searchNames(ana, 'brocoli'))[0]).toBe('Broccoli, raw');
  });
});
