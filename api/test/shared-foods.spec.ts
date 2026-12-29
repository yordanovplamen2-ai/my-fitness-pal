import { randomUUID } from 'node:crypto';
import {
  checkFood,
  fitFood,
  LANGUAGES,
  type FoundFood,
  type MyFood,
  type SearchMoreFoodsResponse,
} from '@calorie-tracker/shared';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createFakeUsda, createUsdaFood } from '../dev/fake-usda';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { entries, foods, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { loadGenericFoods, readGenericFoods } from '../src/foods/load-generic-foods';
import { readSite } from '../src/site';
import {
  add,
  MEKITSA,
  createStart,
  DAY,
  edit,
  list,
  log,
  readDiary,
  remove,
  save,
  search,
  searchNames,
  type User,
} from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const usda = createFakeUsda([createUsdaFood(900_201, 'Guava, raw')]);
const start = createStart(
  createApp(db, readSite({ SITE_OPEN: 'true' }), google.google, usda.usda),
  google,
);
const NEXT_DAY = '2026-12-29';

async function removeFoods(): Promise<void> {
  await db.delete(users);
  await db.delete(foods).where(eq(foods.isShared, true));
  await db.delete(foods).where(eq(foods.isFromUsda, true));
}

async function readRow(id: string) {
  const [row] = await db.select().from(foods).where(eq(foods.id, id));
  return row as typeof row | undefined;
}

/** Adds foods to the database as if a user, or nobody anymore, had shared them. */
async function share(count: number, name: string, ownerId: string | null): Promise<void> {
  const food = { ...MEKITSA, name, ownerId, isShared: true };
  await db.insert(foods).values(Array<typeof food>(count).fill(food));
}

function deleteAccount(user: User) {
  return user.send('DELETE', `/api/account?userId=${user.userId}`);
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

describe('a shared food', () => {
  it('should be found and logged by everyone, labelled as added by a user', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana, { shared: true });

    expect(food.shared).toBe(true);
    for (const query of ['mekitsa', 'mekits', 'mekitza']) {
      expect(await search(boris, query)).toEqual([
        {
          ...{ id: food.id, addedBy: 'other', barcode: null, fromOpenFoodFacts: false },
          ...{ nameBg: null, ...MEKITSA },
        },
      ]);
    }
    expect((await search(ana, 'mekitsa'))[0].addedBy).toBe('me');
    expect((await log(boris, food.id)).status).toBe(200);
    expect(await list(boris)).toEqual([]);
  });

  it('should be private unless the user shares it', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];

    expect((await add(ana)).shared).toBe(false);
    expect((await add(ana, { shared: false })).shared).toBe(false);

    expect(await search(boris, 'mekitsa')).toEqual([]);
  });

  it.each([null, 'true', 1])('should be refused when shared is %j', async (shared) => {
    expect((await save(await start('ana'), { shared })).status).toBe(400);
  });

  it('should never name its owner, also not in an error', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana, { shared: true });
    const answers = [
      await boris.send('POST', '/api/foods/search', { query: 'mekitsa' }),
      await boris.send('POST', '/api/foods/search-more', { query: 'mekitsa' }),
      await log(boris, food.id),
      await boris.send('GET', `/api/entries?day=${DAY}`),
      await save(boris, { copyOf: food.id }),
      await boris.send('GET', '/api/my-foods'),
      await edit(boris, food, { name: 'Mine' }),
      await save(boris, {}, food.id),
      await boris.send('DELETE', `/api/my-foods/${food.id}?userId=${boris.userId}`),
    ];

    for (const answer of answers) {
      const body = await answer.text();
      expect(body).not.toContain(ana.userId);
      expect(body).not.toMatch(/ana@|owner/i);
      expect(body).not.toContain(food.revision);
    }
    expect(food.id).not.toBe(ana.userId);
  });

  it('should only be changed, unshared or deleted by its owner', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana, { shared: true });

    expect((await edit(boris, food, { name: 'Mine' })).status).toBe(404);
    expect((await edit(boris, food, { shared: false })).status).toBe(404);
    expect((await save(boris, { shared: false }, food.id)).status).toBe(409);
    expect(await remove(boris, food.id)).toBe(204);

    expect(await list(ana)).toEqual([food]);
    expect(await searchNames(boris, 'mekitsa')).toEqual(['Mekitsa']);
  });

  it('should show its changes to others, and leave their search once it is unshared', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana, { shared: true });

    const changed = (await (await edit(ana, food, { calories: 300 })).json()) as MyFood;
    expect((await search(boris, 'mekitsa'))[0].calories).toBe(300);

    expect((await edit(ana, changed, { shared: false })).status).toBe(200);
    expect(await search(boris, 'mekitsa')).toEqual([]);
    expect((await log(boris, food.id)).status).toBe(404);
    expect(await searchNames(ana, 'mekitsa')).toEqual(['Mekitsa']);
  });

  it('should leave the search of others once it is deleted', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana, { shared: true });

    await remove(ana, food.id);

    expect(await search(boris, 'mekitsa')).toEqual([]);
    expect((await log(boris, food.id)).status).toBe(404);
  });

  it('should stay shared when an earlier version of the app changes it', async () => {
    const ana = await start('ana');
    const food = await add(ana, { shared: true });

    expect((await edit(ana, food, { shared: undefined, calories: 300 })).status).toBe(200);

    expect(await list(ana)).toMatchObject([{ calories: 300, shared: true }]);
  });

  it.each([{ isGeneric: true }, { isFromUsda: true }, { usdaId: 900_202 }])(
    'should not get %j, because the database refuses it, also without an owner',
    async (mark) => {
      await share(1, 'Mekitsa', null);

      await expect(db.update(foods).set(mark).where(eq(foods.isShared, true))).rejects.toThrow();
    },
  );

  it('should be in the index of the foods for everyone', async () => {
    const [{ definition }] = (
      await db.execute<{ definition: string }>(
        sql`SELECT indexdef AS definition FROM pg_indexes WHERE indexname = 'foods_for_everyone_index'`,
      )
    ).rows;

    expect(definition).toMatch(
      /WHERE \(+is_generic OR is_from_usda OR is_shared OR \(+is_from_open_food_facts AND \(owner_id IS NULL\)+$/,
    );
  });
});

describe('the diary of others', () => {
  it.each<[string, (owner: User, food: MyFood) => Promise<unknown>]>([
    ['edited', (ana, food) => edit(ana, food, { name: 'Pie', calories: 1, servings: [] })],
    ['unshared', (ana, food) => edit(ana, food, { shared: false })],
    ['deleted', (ana, food) => remove(ana, food.id)],
    ['left behind by a deleted account', (ana) => deleteAccount(ana)],
  ])('should stay the same when a shared food is %s', async (_, change) => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana, { shared: true });
    const [entry, removed] = [randomUUID(), randomUUID()];
    await log(boris, food.id, {}, entry);
    await log(boris, food.id, { meal: 'dinner' }, removed);
    await boris.send('PUT', `/api/copies/${randomUUID()}`, {
      userId: boris.userId,
      from: { day: DAY, meal: null },
      to: { day: NEXT_DAY, meal: null },
    });
    const read = async () =>
      [...(await readDiary(boris)), ...(await readDiary(boris, NEXT_DAY))].map((logged) => ({
        ...logged,
        // Empty after the food was deleted.
        foodId: null,
      }));
    const before = await read();
    expect(before).toHaveLength(4);
    await boris.send('DELETE', `/api/entries/${removed}?userId=${boris.userId}`);

    await change(ana, food);

    await boris.send('POST', `/api/entries/${removed}/restore`, { userId: boris.userId });
    expect(await read()).toEqual(before);
    const response = await boris.send('PATCH', `/api/entries/${entry}`, {
      userId: boris.userId,
      meal: 'lunch',
      amount: 1,
      serving: 'slice',
    });
    expect(await response.json()).toMatchObject({
      name: 'Mekitsa',
      grams: 120,
      nutrients: { calories: 348.6 },
    });
  });
});

describe('a corrected copy', () => {
  it('should be private, and replace the original only in the search of its owner', async () => {
    const [ana, boris, vera] = [await start('ana'), await start('boris'), await start('vera')];
    const original = await add(ana, { shared: true });

    const copy = await add(boris, { calories: 300, copyOf: original.id });

    expect(copy).toMatchObject({ shared: false, copyOf: original.id });
    for (const query of ['mekitsa', 'mekitza']) {
      expect(await search(boris, query)).toMatchObject([
        { id: copy.id, calories: 300, addedBy: 'me' },
      ]);
      expect((await search(vera, query)).map(({ id }) => id)).toEqual([original.id]);
      expect((await search(ana, query)).map(({ id }) => id)).toEqual([original.id]);
    }
    expect((await log(vera, copy.id)).status).toBe(404);
    expect(await list(ana)).toEqual([original]);
  });

  it('should also hide the original under a name that only the original has', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { shared: true });

    await add(boris, { name: 'Cheese pie', copyOf: original.id });

    expect(await search(boris, 'mekitsa')).toEqual([]);
  });

  it('should stay as it is when the original is edited or unshared, and still replace it', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { shared: true });
    const copy = await add(boris, { calories: 300, copyOf: original.id });

    const unshared = (await (
      await edit(ana, original, { calories: 1, shared: false })
    ).json()) as MyFood;
    expect(await list(boris)).toEqual([copy]);
    await edit(ana, unshared, { shared: true });

    expect((await search(boris, 'mekitsa')).map(({ id }) => id)).toEqual([copy.id]);
  });

  it('should become a food like any other when the original is deleted', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { shared: true });
    const copy = await add(boris, { copyOf: original.id });
    expect((await edit(boris, copy, { shared: true })).status).toBe(400);

    await remove(ana, original.id);

    expect(await list(boris)).toEqual([{ ...copy, copyOf: null }]);
    expect((await edit(boris, copy, { shared: true })).status).toBe(200);
  });

  it('should bring back the original when it is deleted', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { shared: true });
    const copy = await add(boris, { copyOf: original.id });

    await remove(boris, copy.id);

    expect(await search(boris, 'mekitsa')).toMatchObject([{ id: original.id, addedBy: 'other' }]);
  });

  it('should not be shared, and keep its original when it is edited', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { shared: true });

    expect((await save(boris, { copyOf: original.id, shared: true })).status).toBe(400);
    expect(await list(boris)).toEqual([]);

    const copy = await add(boris, { copyOf: original.id });
    expect((await edit(boris, copy, { calories: 300, copyOf: null })).status).toBe(200);
    expect(await list(boris)).toMatchObject([{ calories: 300, copyOf: original.id }]);
  });

  it('should be added once when it is sent again, and can have a second one', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { shared: true });
    const [id, copy] = [randomUUID(), { copyOf: original.id, revision: randomUUID() }];

    await Promise.all([save(boris, copy, id), save(boris, copy, id)]);
    expect(await list(boris)).toHaveLength(1);

    const second = await add(boris, { copyOf: original.id });
    await remove(boris, id);
    expect((await search(boris, 'mekitsa')).map(({ id }) => id)).toEqual([second.id]);
  });

  it('should be saved without a link when the original is not there for the user', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const hidden = await add(ana);
    const own = await add(boris, { shared: true });

    for (const copyOf of [hidden.id, own.id, randomUUID()]) {
      const response = await save(boris, { copyOf });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ copyOf: null });
    }

    expect(await searchNames(boris, 'mekitsa')).toHaveLength(4);
    expect((await save(boris, { copyOf: 'first' })).status).toBe(400);
  });

  it('should also correct our own foods, and any of them as it is', async () => {
    const boris = await start('boris');
    const [banana] = await search(boris, 'banana');
    expect(banana.addedBy).toBeNull();

    const copy = await add(boris, { ...fitFood(banana, 'en'), calories: 90, copyOf: banana.id });

    const found = await search(boris, 'banana');
    expect(found.map(({ id }) => id)).toContain(copy.id);
    expect(found.map(({ id }) => id)).not.toContain(banana.id);
    const generic = await readGenericFoods();
    const refused = LANGUAGES.flatMap((language) =>
      generic.filter((food) => !checkFood(fitFood({ ...food, id: '' }, language)).food),
    );
    expect(refused).toEqual([]);
  });

  it('should still be found by both names of our food, whichever it has', async () => {
    const boris = await start('boris');
    const [banana] = await search(boris, 'banana');

    const copy = await add(boris, { ...fitFood(banana, 'bg'), copyOf: banana.id });

    expect(copy).toMatchObject({ name: 'Банан', nameBg: null });
    expect((await search(boris, 'банан'))[0].id).toBe(copy.id);
    expect((await search(boris, 'bananas')).map(({ id }) => id)).toContain(copy.id);
  });

  it('should replace a food from USDA, also in the larger database', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    await log(ana, '', { foodId: undefined, usdaId: 900_201, amount: 100, serving: null });
    const [guava] = await search(boris, 'guava');
    const searchMore = async (user: User) => {
      const response = await user.send('POST', '/api/foods/search-more', { query: 'guava' });
      return ((await response.json()) as SearchMoreFoodsResponse).foods;
    };

    await add(boris, { ...fitFood(guava, 'en'), name: 'Feijoa', copyOf: guava.id });

    expect(await search(boris, 'guava')).toEqual([]);
    expect(await searchMore(boris)).toEqual([]);
    expect(await searchMore(ana)).toMatchObject([{ usdaId: 900_201 }]);
  });

  it.each([
    { how: 'without an owner', change: { ownerId: null } },
    { how: 'shared', change: { isShared: true } },
  ])('should not be $how, because the database refuses it', async ({ change }) => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { shared: true });
    const copy = await add(boris, { copyOf: original.id });

    await expect(db.update(foods).set(change).where(eq(foods.id, copy.id))).rejects.toThrow();
  });
});

describe('deleting an account', () => {
  it('should keep the shared foods without an owner, and remove the others', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const shared = await add(ana, { shared: true });
    const hidden = await add(ana, { name: 'Secret pie' });
    const theirs = await add(boris, { name: 'Boza', shared: true });
    const copy = await add(ana, { name: 'Better boza', copyOf: theirs.id });
    const copyOfShared = await add(boris, { copyOf: shared.id });
    await log(ana, shared.id);

    expect((await deleteAccount(ana)).status).toBe(204);

    expect(await readRow(shared.id)).toMatchObject({ ownerId: null, isShared: true });
    expect(JSON.stringify(await readRow(shared.id))).not.toContain(ana.userId);
    expect(await readRow(hidden.id)).toBeUndefined();
    expect(await readRow(copy.id)).toBeUndefined();
    expect(await list(boris)).toEqual([theirs, copyOfShared]);
    expect(await db.$count(entries)).toBe(0);
    const again = await start('ana');
    expect(await list(again)).toEqual([]);
    expect(await search(again, 'mekitsa')).toEqual([
      {
        id: shared.id,
        addedBy: 'other',
        barcode: null,
        fromOpenFoodFacts: false,
        nameBg: null,
        ...MEKITSA,
      },
    ]);
  });

  it('should leave a food that nobody can change, unshare or delete', async () => {
    const ana = await start('ana');
    const food = await add(ana, { shared: true });
    await deleteAccount(ana);
    const again = await start('ana');
    const before = await readRow(food.id);

    expect((await edit(again, food, { name: 'Mine' })).status).toBe(404);
    expect((await save(again, {}, food.id)).status).toBe(409);
    expect(await remove(again, food.id)).toBe(204);
    await loadGenericFoods(db);
    await loadGenericFoods(db);

    expect(await readRow(food.id)).toEqual(before);
  });

  it('should still rank a name with accents like one without', async () => {
    const ana = await start('ana');
    await add(ana, { name: 'Purée', shared: true });
    await add(ana, { name: 'Mekitsa with puree', shared: true });
    await deleteAccount(ana);

    const found = await search(await start('boris'), 'puree');

    expect(found.filter(({ addedBy }) => addedBy).map(({ name }) => name)).toEqual([
      'Purée',
      'Mekitsa with puree',
    ]);
  });

  it('should remove or keep a food that is shared at the same time, and never fail', async () => {
    const ana = await start('ana');
    const food = await add(ana);

    const [saved, deleted] = await Promise.all([
      edit(ana, food, { shared: true }),
      deleteAccount(ana),
    ]);

    expect(deleted.status).toBe(204);
    expect(saved.status).toBeLessThan(500);
    const row = await readRow(food.id);
    expect(row ?? { ownerId: null, isShared: true }).toMatchObject({
      ownerId: null,
      isShared: true,
    });
  });
});

describe('ranking the foods of others', () => {
  const isOurs = ({ addedBy }: FoundFood) => addedBy === null;

  it('should never push out our own foods, and show at most 10', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const before = await search(boris, 'rice');
    await share(30, 'Rice', ana.userId);
    await share(30, 'Rice', null);

    const found = await search(boris, 'rice');

    expect(found.filter(isOurs)).toEqual(before);
    expect(found[0]).toEqual(before[0]);
    expect(found.filter(({ addedBy }) => addedBy === 'other')).toHaveLength(10);
  });

  it('should come after our foods that match as well, and before those that match less', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    await add(boris, { name: 'Ricey snack' });
    await add(ana, { name: 'Rice', shared: true });

    const found = await search(boris, 'rice');

    const names = found.map(({ name }) => name);
    expect(names.indexOf('Rice')).toBe(names.length - 2);
    expect(names.at(-1)).toBe('Ricey snack');
  });

  it('should not hide what our foods would match with a typo', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const before = await search(boris, 'bananna');
    await add(ana, { name: 'Bananna', shared: true });

    const found = await search(boris, 'bananna');

    expect(found[0]).toMatchObject({ name: 'Bananna', addedBy: 'other' });
    expect(found.slice(1)).toEqual(before);
  });
});
