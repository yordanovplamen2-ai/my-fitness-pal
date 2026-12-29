import { randomUUID } from 'node:crypto';
import type {
  Amount,
  Entry,
  EntryFoodsResponse,
  NamedAmount,
  SavedMeal,
} from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { entries, savedMeals, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { add, createStart, DAY, edit, log, readDiary, remove, type User } from './food-users';
import {
  AYRAN,
  change,
  create,
  list,
  logged,
  logMeal,
  pick,
  readFromDiary,
  removeMeal,
  save,
} from './saved-meal-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const start = createStart(createApp(db, readSite({ SITE_OPEN: 'true' }), google.google), google);

/** 3 slices of mekitsa and 1,000 g of ayran. */
const DISH_CALORIES = 1046 + 350;
const DISH_GRAMS = 1360;

/** A user with a dish for 4 portions, which weighs 1,200 g once it is cooked. */
async function startWithDish(makes: object = { portions: 4, cookedGrams: 1200 }) {
  const user = await start('ana');
  const [mekitsa, ayran] = [await add(user), await add(user, AYRAN)];
  const foods = [pick(mekitsa, 3), pick(ayran, 1000, null)];
  const dish = await create(user, foods, { name: 'Dish', ...makes });
  return { user, mekitsa, ayran, foods, dish };
}

function update(user: User, { id, revision, ...dish }: SavedMeal, changes: object) {
  return save(user, dish.foods, { ...dish, basedOn: revision, ...changes }, id);
}

async function readFoods(user: User, id: string): Promise<EntryFoodsResponse> {
  const response = await user.send('GET', `/api/entries/${id}/foods`);
  expect(response.status).toBe(200);
  return (await response.json()) as EntryFoodsResponse;
}

function sendFoods(
  user: User,
  id: string,
  basedOn: unknown,
  amounts: unknown,
  userId: string | undefined = user.userId,
  attempts: unknown = [],
) {
  return user.send('PUT', `/api/entries/${id}/foods`, { userId, basedOn, amounts, attempts });
}

const toAmounts = (foods: readonly NamedAmount[]) =>
  foods.map(({ name, amount, serving }) => ({ name, amount, serving }));

/** Changes the foods of an entry as the app does. */
async function changeFoods(
  user: User,
  id: string,
  changeAmounts: (amounts: readonly Amount[]) => readonly (Amount | null)[],
): Promise<Entry> {
  const { foods } = await readFoods(user, id);
  const response = await sendFoods(user, id, toAmounts(foods), changeAmounts(toAmounts(foods)));
  expect(response.status).toBe(200);
  return (await response.json()) as Entry;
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

describe('what a saved meal makes', () => {
  it('should be one portion without a cooked weight by default', async () => {
    const { user, foods, dish } = await startWithDish({});

    expect(dish).toMatchObject({ portions: 1, cookedGrams: null, foods });
    expect(await list(user)).toEqual([dish]);
  });

  it.each([1, 3, 7, 100])('should keep the foods as entered for %s portions', async (portions) => {
    const { user, foods, dish } = await startWithDish({ portions, cookedGrams: 1200.5 });

    expect(dish).toMatchObject({ portions, cookedGrams: 1200.5, foods });
    expect(await list(user)).toEqual([dish]);
  });

  it('should stay when an earlier version of the app changes the foods', async () => {
    const { user, dish } = await startWithDish();

    await update(user, dish, { name: 'Other', portions: undefined, cookedGrams: undefined });

    expect(await list(user)).toMatchObject([
      { name: 'Other', portions: 4, cookedGrams: 1200, foods: dish.foods },
    ]);
  });

  it('should be changed and removed', async () => {
    const { user, dish } = await startWithDish();

    await update(user, dish, { portions: 1, cookedGrams: null });

    expect(await list(user)).toMatchObject([{ portions: 1, cookedGrams: null, foods: dish.foods }]);
  });

  it.each([
    [{ portions: 0 }],
    [{ portions: -1 }],
    [{ portions: 1.5 }],
    [{ portions: 101 }],
    [{ portions: 1e300 }],
    [{ portions: '4' }],
    [{ portions: null }],
    [{ cookedGrams: 0 }],
    [{ cookedGrams: -5 }],
    [{ cookedGrams: 0.05 }],
    [{ cookedGrams: 1e300 }],
    [{ cookedGrams: 5000.1 }],
    [{ cookedGrams: '1200' }],
    [{ cookedGrams: {} }],
  ])('should be refused with %j', async (wrong) => {
    const ana = await start('ana');

    expect((await save(ana, [pick(await add(ana))], wrong)).status).toBe(400);

    expect(await list(ana)).toEqual([]);
  });

  it('should limit the weight of a portion, and not of the whole', async () => {
    const ana = await start('ana');
    const ayran = pick(await add(ana, AYRAN), 5000, null);
    const heavy = [ayran, ayran, ayran, ayran];

    expect((await save(ana, heavy, { portions: 3 })).status).toBe(400);
    expect((await save(ana, heavy, { portions: 4 })).status).toBe(200);
    expect((await save(ana, heavy, { portions: 4, cookedGrams: 20_001 })).status).toBe(400);
    expect((await save(ana, heavy, { portions: 4, cookedGrams: 20_000 })).status).toBe(200);
  });

  it('should limit a food by its amount in one portion', async () => {
    const ana = await start('ana');
    const mekitsa = await add(ana);
    const dish = await create(ana, [pick(mekitsa, 40)], { portions: 10 });

    // Together they weigh more than one portion can.
    await edit(ana, mekitsa, { servings: [{ name: 'slice', grams: 130 }] });
    const [now] = await list(ana);
    expect(now.foods).toMatchObject([{ amount: 40, serving: 'slice', grams: 5200 }]);
    const entry = await logged(ana, dish.id);
    expect(entry.grams).toBe(520);
    expect((await readFoods(ana, entry.id)).foods).toMatchObject([{ amount: 4, grams: 520 }]);

    const send = (portions: number, amount: number) =>
      update(ana, now, { portions, foods: [{ ...now.foods[0], amount }] });
    expect((await send(3, 301)).status).toBe(400);
    expect((await send(1, 40)).status).toBe(400);
    expect((await send(3, 40)).status).toBe(200);
  });

  it('should follow a changed food in the whole, and keep a deleted one', async () => {
    const { user, mekitsa, ayran, dish } = await startWithDish({ portions: 7 });
    await edit(user, mekitsa, { servings: [{ name: 'slice', grams: 100 }] });
    await remove(user, ayran.id);

    expect((await list(user))[0].foods).toEqual([
      { ...dish.foods[0], servings: [{ name: 'slice', grams: 100 }], grams: 300 },
      { ...dish.foods[1], foodId: null },
    ]);
  });

  it('should read what an earlier version of the API stored', async () => {
    const { user, dish } = await startWithDish({});
    // It leaves out the new columns, which have their defaults then.
    await db.update(savedMeals).set({ foods: dish.foods, name: 'Old' });

    expect(await list(user)).toEqual([{ ...dish, name: 'Old' }]);
  });
});

describe('logging a part of a saved meal', () => {
  it.each([
    [1, 0.25],
    [0.5, 0.125],
    [1.25, 0.3125],
    [4, 1],
  ])('should log %s portions', async (amount, share) => {
    const { user, dish } = await startWithDish();

    const entry = await logged(user, dish.id, { amount });

    expect(entry).toMatchObject({ amount, serving: 'portion', grams: 1200 * share });
    expect(entry.servings).toEqual([{ name: 'portion', grams: 300 }]);
    expect(entry.nutrients.calories).toBe(DISH_CALORIES * share);
    expect(await readDiary(user)).toEqual([entry]);
  });

  it('should log grams of the cooked weight, and all of it as the whole', async () => {
    const { user, dish } = await startWithDish({ portions: 7, cookedGrams: 1100 });

    const part = await logged(user, dish.id, { amount: 275, serving: null });
    const all = await logged(user, dish.id, { amount: 1100, serving: null });

    expect(part).toMatchObject({ amount: 275, serving: null, grams: 275 });
    expect(part.nutrients.calories).toBe(DISH_CALORIES / 4);
    expect(all.nutrients.calories).toBe(DISH_CALORIES);
    expect((await logged(user, dish.id, { amount: 7 })).nutrients).toEqual(all.nutrients);
  });

  it('should refuse grams without a cooked weight', async () => {
    const { user, dish } = await startWithDish({ portions: 4 });

    expect((await logMeal(user, dish.id, { amount: 100, serving: null })).status).toBe(400);
    expect((await logged(user, dish.id)).grams).toBe(DISH_GRAMS / 4);
  });

  it.each([
    [{ amount: 0 }],
    [{ amount: -1 }],
    [{ amount: 0.001 }],
    [{ amount: 14.8 }],
    [{ amount: 1e300 }],
    [{ amount: '1' }],
    [{ amount: null }],
    [{ amount: 0, serving: null }],
    [{ amount: -100, serving: null }],
    [{ amount: 100.05, serving: null }],
    // More than 5 kg before cooking.
    [{ amount: 4412, serving: null }],
    [{ amount: '100', serving: null }],
    [{ serving: 'slice' }],
    [{ serving: undefined }],
  ])('should be refused with %j', async (wrong) => {
    const { user, dish } = await startWithDish();
    const entry = await logged(user, dish.id);

    expect((await logMeal(user, dish.id, wrong)).status).toBe(400);
    expect((await change(user, entry.id, wrong)).status).toBe(400);

    expect(await readDiary(user)).toEqual([entry]);
  });

  it('should switch an entry between portions and grams', async () => {
    const { user, dish } = await startWithDish();
    const entry = await logged(user, dish.id);

    await change(user, entry.id, { amount: 450, serving: null });
    const [inGrams] = await readDiary(user);
    expect(inGrams).toMatchObject({ amount: 450, serving: null, grams: 450 });
    expect(inGrams.nutrients.calories).toBe(DISH_CALORIES * 0.375);

    await change(user, entry.id, {});
    expect(await readDiary(user)).toEqual([entry]);
  });

  it('should not change past entries when the portions or the cooked weight change', async () => {
    const { user, dish } = await startWithDish();
    const before = [
      await logged(user, dish.id),
      await logged(user, dish.id, { amount: 100, serving: null }),
    ];

    const changed = await update(user, dish, { portions: 2, cookedGrams: null });

    expect(changed.status).toBe(200);
    expect(await readDiary(user)).toEqual(before);
    // They can still be changed as they were logged.
    expect((await change(user, before[0].id, { amount: 200, serving: null })).status).toBe(200);
    // New ones follow the saved meal.
    expect((await logged(user, dish.id)).nutrients.calories).toBe(DISH_CALORIES / 2);
    expect((await logMeal(user, dish.id, { amount: 100, serving: null })).status).toBe(400);
  });

  it('should not offer grams for an entry from before the cooked weight was entered', async () => {
    const { user, dish } = await startWithDish({ portions: 4 });
    const entry = await logged(user, dish.id);
    await update(user, dish, { cookedGrams: 1200 });

    expect((await change(user, entry.id, { amount: 100, serving: null })).status).toBe(400);
    expect(await readDiary(user)).toEqual([entry]);
  });

  it('should keep all of it when it is copied, removed and brought back', async () => {
    const { user, dish } = await startWithDish();
    const entry = await logged(user, dish.id, { amount: 275, serving: null });
    await user.send('PUT', `/api/copies/${randomUUID()}`, {
      ...{ userId: user.userId, from: { day: DAY, meal: null } },
      to: { day: '2026-12-29', meal: null },
    });
    const [copied] = await readDiary(user, '2026-12-29');
    expect(copied).toEqual({ ...entry, id: copied.id });

    await user.send('DELETE', `/api/entries/${entry.id}?userId=${user.userId}`);
    await user.send('POST', `/api/entries/${entry.id}/restore`, { userId: user.userId });

    expect(await readDiary(user)).toEqual([entry]);
  });

  it('should keep nothing of it when a food replaces the entry', async () => {
    const { user, mekitsa, dish } = await startWithDish();
    const id = randomUUID();
    await logMeal(user, dish.id, {}, id);
    await log(user, mekitsa.id, {}, id);

    const [row] = await db.select().from(entries).where(eq(entries.id, id));

    expect(row).toMatchObject({
      ...{ savedMealFoods: null, savedMealPortions: null, savedMealCookedGrams: null },
    });
  });

  it('should start a saved meal from the diary with the foods that were eaten', async () => {
    const { user, dish } = await startWithDish();
    await logged(user, dish.id, { amount: 600, serving: null });

    expect(await readFromDiary(user)).toEqual([
      { ...dish.foods[0], amount: 1.5, grams: 180 },
      { ...dish.foods[1], amount: 500, grams: 500 },
    ]);
  });

  it('should read an entry that an earlier version of the API stored', async () => {
    const { user, dish } = await startWithDish({});
    const entry = await logged(user, dish.id);
    await db
      .update(entries)
      .set({ savedMealFoods: dish.foods, savedMealPortions: null, savedMealCookedGrams: null });

    expect(await readDiary(user)).toEqual([entry]);
  });
});

describe('changing the foods of a logged saved meal', () => {
  it('should list the foods in the amount that was logged', async () => {
    const { user, dish } = await startWithDish();
    const entry = await logged(user, dish.id, { amount: 2 });

    expect(await readFoods(user, entry.id)).toEqual({
      entry,
      foods: [
        { ...dish.foods[0], amount: 1.5, grams: 180 },
        { ...dish.foods[1], amount: 500, grams: 500 },
      ],
    });
  });

  it('should change only that entry', async () => {
    const { user, dish } = await startWithDish();
    const other = await logged(user, dish.id);
    const entry = await logged(user, dish.id);
    await user.send('PUT', `/api/copies/${randomUUID()}`, {
      ...{ userId: user.userId, from: { day: DAY, meal: null } },
      to: { day: '2026-12-29', meal: null },
    });
    const copies = await readDiary(user, '2026-12-29');
    const saved = await list(user);

    const changed = await changeFoods(user, entry.id, ([slices]) => [
      { ...slices, amount: 1 },
      { amount: 100, serving: null },
    ]);

    // One slice and 100 g of ayran, as when they are logged one by one.
    expect(changed.nutrients).toMatchObject({ calories: 349 + 35, protein: 12.8 });
    expect(changed).toMatchObject({ amount: 1, serving: 'portion', grams: 300 });
    expect(await readDiary(user)).toEqual([other, changed]);
    expect(await readDiary(user, '2026-12-29')).toEqual(copies);
    expect(await list(user)).toEqual(saved);
    expect((await readFoods(user, entry.id)).foods).toMatchObject([
      { amount: 1, serving: 'slice', grams: 120 },
      { amount: 100, serving: null, grams: 100 },
    ]);
  });

  it.each([
    [{ portions: 1 }, { amount: 1 }],
    [{ portions: 4 }, { amount: 0.5 }],
    [{ portions: 7 }, { amount: 1.33 }],
    [
      { portions: 7, cookedGrams: 1100 },
      { amount: 275, serving: null },
    ],
  ])('should keep the amount of the entry, with %j and %j', async (makes, amount) => {
    const { user, dish } = await startWithDish(makes);
    const entry = await logged(user, dish.id, amount);

    const changed = await changeFoods(user, entry.id, () => [
      { amount: 1, serving: 'slice' },
      null,
    ]);

    expect(changed).toMatchObject({ ...amount, meal: entry.meal, savedMealId: dish.id });
    expect(changed.grams).toBe('cookedGrams' in makes ? 275 : 120);
    expect(changed.nutrients.calories).toBe(349);
    // A new amount changes the foods with it.
    const { status } = await change(user, entry.id, { ...amount, amount: amount.amount * 2 });
    expect(status).toBe(200);
    expect((await readFoods(user, entry.id)).foods).toMatchObject([{ amount: 2, grams: 240 }]);
    expect((await readDiary(user))[0].nutrients.calories).toBe(698);
  });

  it('should leave the entry as it is when nothing changes', async () => {
    const { user, dish } = await startWithDish({ portions: 7 });
    const entry = await logged(user, dish.id);

    expect(await changeFoods(user, entry.id, (amounts) => amounts)).toEqual(entry);
  });

  it('should work after the saved meal and its foods were changed or deleted', async () => {
    const { user, mekitsa, ayran, dish } = await startWithDish();
    const { id } = await logged(user, dish.id, { amount: 4 });
    await edit(user, mekitsa, { calories: 1, servings: [] });
    await remove(user, ayran.id);
    await removeMeal(user, dish.id);

    const changed = await changeFoods(user, id, ([slices]) => [
      { ...slices, amount: 2 },
      { amount: 200, serving: null },
    ]);

    expect(changed).toMatchObject({ savedMealId: null, nutrients: { calories: 697 + 70 } });
  });

  it('should be kept by later copies, undo and a saved meal from the diary', async () => {
    const { user, dish } = await startWithDish();
    const { id } = await logged(user, dish.id);
    const changed = await changeFoods(user, id, ([, ayran]) => [null, ayran]);
    await user.send('PUT', `/api/copies/${randomUUID()}`, {
      ...{ userId: user.userId, from: { day: DAY, meal: null } },
      to: { day: '2026-12-29', meal: null },
    });
    const [copied] = await readDiary(user, '2026-12-29');
    expect(copied).toEqual({ ...changed, id: copied.id });

    await user.send('DELETE', `/api/entries/${id}?userId=${user.userId}`);
    await user.send('POST', `/api/entries/${id}/restore`, { userId: user.userId });

    expect(await readDiary(user)).toEqual([changed]);
    expect(await readFromDiary(user)).toEqual([{ ...dish.foods[1], amount: 250, grams: 250 }]);
  });

  it('should succeed again when the answer was lost, but not replace another change', async () => {
    const { user, dish } = await startWithDish();
    const entry = await logged(user, dish.id);
    const basedOn = toAmounts((await readFoods(user, entry.id)).foods);
    const send = (amount: number) =>
      sendFoods(user, entry.id, basedOn, [null, { amount, serving: null }]);

    expect((await send(100)).status).toBe(200);
    expect((await send(100)).status).toBe(200);
    expect((await send(200)).status).toBe(412);

    expect((await readDiary(user))[0].nutrients.calories).toBe(35);
  });

  it('should replace an earlier attempt whose answer was lost', async () => {
    const { user, dish } = await startWithDish();
    const { id } = await logged(user, dish.id);
    const basedOn = toAmounts((await readFoods(user, id)).foods);
    const lost = [null, { amount: 100, serving: null }];
    expect((await sendFoods(user, id, basedOn, lost)).status).toBe(200);
    const send = (amounts: unknown) => sendFoods(user, id, basedOn, amounts, undefined, [lost]);

    // The lost one left out the first food, so its values are gone.
    expect((await send(basedOn)).status).toBe(412);
    expect((await send([null, { amount: 200, serving: null }])).status).toBe(200);

    expect((await readDiary(user))[0].nutrients.calories).toBe(70);
    for (const attempts of [undefined, null, [null], [[null]], ['1'], Array(100).fill(lost)]) {
      const body = { userId: user.userId, basedOn, amounts: lost, attempts };
      expect((await user.send('PUT', `/api/entries/${id}/foods`, body)).status).toBe(400);
    }
  });

  it('should be refused when the amount of the entry was changed meanwhile', async () => {
    const { user, dish } = await startWithDish();
    const { id } = await logged(user, dish.id);
    const basedOn = toAmounts((await readFoods(user, id)).foods);
    await change(user, id, { amount: 2 });

    expect((await sendFoods(user, id, basedOn, [null, basedOn[1]])).status).toBe(412);
  });

  it.each([
    [[]],
    [[null, null]],
    [[null]],
    [undefined],
    ['all'],
    [['1', null]],
    [[{}, null]],
    [[{ amount: 0, serving: 'slice' }, null]],
    [[{ amount: -1, serving: 'slice' }, null]],
    [[{ amount: '1', serving: 'slice' }, null]],
    [[{ amount: 1e300, serving: null }, null]],
    [[{ amount: 1, serving: 'glass' }, null]],
    [
      [
        { amount: 4000, serving: null },
        { amount: 1000.1, serving: null },
      ],
    ],
  ])('should be refused with %j', async (amounts) => {
    const { user, dish } = await startWithDish();
    const entry = await logged(user, dish.id);
    const { foods } = await readFoods(user, entry.id);

    expect((await sendFoods(user, entry.id, toAmounts(foods), amounts)).status).toBe(400);
    expect((await sendFoods(user, entry.id, amounts, amounts)).status).not.toBe(200);

    expect(await readDiary(user)).toEqual([entry]);
  });

  it('should not exist for a food, or without an entry', async () => {
    const ana = await start('ana');
    const id = randomUUID();
    await log(ana, (await add(ana)).id, {}, id);
    const food = [{ name: 'Mekitsa', amount: 2, serving: 'slice' }];

    for (const other of [id, randomUUID()]) {
      expect((await ana.send('GET', `/api/entries/${other}/foods`)).status).toBe(404);
      expect((await sendFoods(ana, other, food, food)).status).toBe(404);
    }
    expect((await ana.send('GET', '/api/entries/first/foods')).status).toBe(400);
    expect((await sendFoods(ana, 'first', food, food)).status).toBe(400);
  });

  it("should not be possible in another user's diary", async () => {
    const { user: ana, dish } = await startWithDish();
    const entry = await logged(ana, dish.id);
    const { foods } = await readFoods(ana, entry.id);
    const boris = await start('boris');
    const change = [null, { amount: 1, serving: null }] as const;
    const send = (userId?: string) =>
      sendFoods(boris, entry.id, toAmounts(foods), change, userId).then(({ status }) => status);

    expect((await boris.send('GET', `/api/entries/${entry.id}/foods`)).status).toBe(404);
    expect(await send()).toBe(404);
    // From a tab that still shows the other user.
    expect(await send(ana.userId)).toBe(409);
    expect((await logMeal(boris, dish.id, { amount: 10, serving: null })).status).toBe(404);
    expect((await update(boris, dish, { portions: 1 })).status).not.toBe(200);

    expect(await readDiary(ana)).toEqual([entry]);
    expect(await list(ana)).toEqual([dish]);
  });

  it('should need a session and consent', async () => {
    const ana = await start('ana', false);
    const path = `/api/entries/${randomUUID()}/foods`;
    const requests = async () => [
      (await ana.send('GET', path)).status,
      (await ana.send('PUT', path, {})).status,
    ];

    expect(await requests()).toEqual([403, 403]);
    await ana.send('DELETE', '/api/session');
    expect(await requests()).toEqual([401, 401]);
  });
});
