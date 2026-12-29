import { randomUUID } from 'node:crypto';
import {
  type Entry,
  type LoggedFoodsResponse,
  MAX_SAVED_MEALS,
  type SavedMeal,
  type SavedMealFood,
  type SavedMealsResponse,
} from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { entries, foods, savedMeals, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import {
  add,
  BANITSA,
  createStart,
  DAY,
  edit,
  log,
  readDiary,
  remove,
  type User,
} from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const start = createStart(createApp(db, readSite({ SITE_OPEN: 'true' }), google.google), google);

const AYRAN = {
  ...{ name: 'Ayran', calories: 35, protein: 1.7, carbs: 2.5, fat: 2 },
  ...{ fibre: null, sugar: 2.5, saturatedFat: null, salt: 0.5, servings: [] },
};
/** Two slices of banitsa and 200 g of ayran, each rounded as it is shown. */
const BREAKFAST_NUTRIENTS = {
  calories: 697 + 70,
  protein: 25.6,
  carbs: 64.8 + 5,
  fat: 38.4 + 4,
  fibre: 0,
  sugar: 5,
  saturatedFat: 16.8,
  salt: 4.14,
  incomplete: ['fibre', 'sugar', 'saturatedFat'],
};

/** A food as the app sends it. */
function pick(
  { id, name, servings, ...food }: Parameters<typeof edit>[1],
  amount = 2,
  serving: string | null = 'slice',
): SavedMealFood {
  const { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt } = food;
  const nutrients = { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt };
  const grams = amount * (servings.find((other) => other.name === serving)?.grams ?? 1);
  return { foodId: id, name, servings, ...nutrients, amount, serving, grams };
}

function save(
  user: User,
  mealFoods: readonly object[],
  changes: object = {},
  id: string = randomUUID(),
): Promise<Response> {
  return user.send('PUT', `/api/saved-meals/${id}`, {
    userId: user.userId,
    basedOn: null,
    revision: randomUUID(),
    attempts: [],
    name: 'Breakfast',
    foods: mealFoods,
    ...changes,
  });
}

async function create(user: User, mealFoods: readonly object[], changes?: object) {
  const response = await save(user, mealFoods, changes);
  expect(response.status).toBe(200);
  return (await response.json()) as SavedMeal;
}

async function list(user: User): Promise<readonly SavedMeal[]> {
  const response = await user.send('GET', '/api/saved-meals');
  expect(response.status).toBe(200);
  return ((await response.json()) as SavedMealsResponse).savedMeals;
}

function logMeal(user: User, savedMealId: string, changes: object = {}, id: string = randomUUID()) {
  return user.send('PUT', `/api/entries/${id}`, {
    ...{ userId: user.userId, day: DAY, meal: 'breakfast', savedMealId },
    ...{ amount: 1, serving: 'portion', ...changes },
  });
}

async function logged(user: User, savedMealId: string, changes?: object): Promise<Entry> {
  const response = await logMeal(user, savedMealId, changes);
  expect(response.status).toBe(200);
  return (await response.json()) as Entry;
}

function change(user: User, id: string, changes: object) {
  return user.send('PATCH', `/api/entries/${id}`, {
    ...{ userId: user.userId, meal: 'breakfast', amount: 1, serving: 'portion', ...changes },
  });
}

async function readFromDiary(user: User, meal = 'breakfast', day = DAY) {
  const response = await user.send('GET', `/api/saved-meals/from-diary?day=${day}&meal=${meal}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as LoggedFoodsResponse).foods;
}

function removeMeal(user: User, id: string, userId = user.userId) {
  return user.send('DELETE', `/api/saved-meals/${id}?userId=${userId}`);
}

async function removeAll(): Promise<void> {
  await db.delete(users);
  await db.delete(foods).where(eq(foods.isShared, true));
}

/** A user with a saved breakfast. */
async function startWithBreakfast(name = 'ana') {
  const user = await start(name);
  const [banitsa, ayran] = [await add(user), await add(user, AYRAN)];
  const breakfast = await create(user, [pick(banitsa), pick(ayran, 200, null)]);
  return { user, banitsa, ayran, breakfast };
}

beforeEach(async () => {
  await removeAll();
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DAY}T12:00:00Z`) });
});

afterEach(() => vi.useRealTimers());

afterAll(async () => {
  await removeAll();
  await db.$client.end();
});

describe('saving a saved meal', () => {
  it('should store a name and foods with amounts', async () => {
    const ana = await start('ana');
    const [banitsa, ayran] = [await add(ana), await add(ana, AYRAN)];
    const mealFoods = [pick(banitsa), pick(ayran, 200, null)];

    const breakfast = await create(ana, mealFoods, { name: '  My\nbreakfast ' });

    expect(breakfast).toMatchObject({ name: 'My breakfast', foods: mealFoods });
    expect(await list(ana)).toEqual([breakfast]);
  });

  it('should read the food itself, and not what was sent with its ID', async () => {
    const ana = await start('ana');
    const banitsa = await add(ana);

    const { foods: stored } = await create(ana, [{ ...pick(banitsa), name: 'Water', calories: 0 }]);

    expect(stored).toEqual([pick(banitsa)]);
  });

  it('should accept a generic food', async () => {
    const ana = await start('ana');
    const [egg] = await db.select().from(foods).where(eq(foods.isGeneric, true)).limit(1);

    const { foods: stored } = await create(ana, [
      { ...pick(await add(ana), 60, null), foodId: egg.id },
    ]);

    expect(stored).toMatchObject([{ foodId: egg.id, name: egg.name, grams: 60 }]);
  });

  it('should replace the name and the foods, and keep the ID', async () => {
    const { user, ayran, breakfast } = await startWithBreakfast();

    const response = await save(
      user,
      [pick(ayran, 300, null)],
      { basedOn: breakfast.revision, name: 'Drink' },
      breakfast.id,
    );

    expect(response.status).toBe(200);
    expect(await list(user)).toMatchObject([
      { id: breakfast.id, name: 'Drink', foods: [{ name: 'Ayran', grams: 300 }] },
    ]);
  });

  it('should store it once when it is sent several times at once', async () => {
    const ana = await start('ana');
    const [food, id, revision] = [pick(await add(ana)), randomUUID(), randomUUID()];

    const responses = await Promise.all([1, 2, 3].map(() => save(ana, [food], { revision }, id)));

    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(await list(ana)).toHaveLength(1);
  });

  it('should replace an earlier attempt, but not a change from another device', async () => {
    const { user, ayran, breakfast } = await startWithBreakfast();
    const [food, lost] = [pick(ayran, 1, null), randomUUID()];
    const send = (changes: object) =>
      save(user, [food], { basedOn: breakfast.revision, ...changes }, breakfast.id);
    expect((await send({ revision: lost })).status).toBe(200);

    expect((await send({ name: 'Other device' })).status).toBe(412);
    expect((await send({ name: 'Again', attempts: [lost] })).status).toBe(200);

    expect(await list(user)).toMatchObject([{ name: 'Again' }]);
  });

  it('should be refused when it was deleted', async () => {
    const { user, ayran, breakfast } = await startWithBreakfast();
    await removeMeal(user, breakfast.id);

    const changes = { basedOn: breakfast.revision };

    expect((await save(user, [pick(ayran, 1, null)], changes, breakfast.id)).status).toBe(404);
  });

  it('should be refused above the limit', async () => {
    const { user, ayran, breakfast } = await startWithBreakfast();
    const { userId } = user;
    await db.insert(savedMeals).values(
      Array.from({ length: MAX_SAVED_MEALS - 1 }, () => ({
        ...{ id: randomUUID(), userId, revision: '', name: 'Other', foods: breakfast.foods },
      })),
    );

    expect((await save(user, [pick(ayran, 1, null)])).status).toBe(422);
    const changes = { basedOn: breakfast.revision };
    expect((await save(user, [pick(ayran, 1, null)], changes, breakfast.id)).status).toBe(200);
  });

  it.each([
    [{ name: '' }],
    [{ name: '...' }],
    [{ name: 'x'.repeat(101) }],
    [{ name: 5 }],
    [{ foods: [] }],
    [{ foods: undefined }],
    [{ foods: [null] }],
    [{ revision: 'first' }],
    [{ basedOn: undefined }],
    [{ attempts: undefined }],
  ])('should be refused with %j', async (wrong) => {
    const ana = await start('ana');

    expect((await save(ana, [pick(await add(ana))], wrong)).status).toBe(400);

    expect(await list(ana)).toEqual([]);
  });

  it.each([
    [{ amount: 0 }],
    [{ amount: '2' }],
    [{ amount: 1.125 }],
    [{ amount: 5001, serving: null }],
    [{ serving: 'glass' }],
    [{ serving: undefined }],
    [{ foodId: undefined }],
    [{ foodId: 'banitsa' }],
    [{ foodId: null, name: '' }],
    [{ foodId: null, calories: -1 }],
    [{ foodId: null, calories: '5' }],
    [{ foodId: null, fat: null }],
    [{ foodId: null, salt: undefined }],
    [{ foodId: null, servings: null }],
    [{ foodId: null, servings: [{ name: 'slice', grams: 0 }] }],
  ])('should be refused for a food with %j', async (wrong) => {
    const ana = await start('ana');

    expect((await save(ana, [{ ...pick(await add(ana)), ...wrong }])).status).toBe(400);
  });

  it('should store only the serving in use of a food without an ID', async () => {
    const ana = await start('ana');
    const food = { ...pick(await add(ana)), foodId: null };
    const others = Array.from({ length: 99 }, (_, index) => ({ name: `Bowl ${index}`, grams: 9 }));

    const { foods: stored } = await create(ana, [
      { ...food, servings: [...others, ...food.servings] },
      { ...food, servings: others, amount: 5, serving: null, grams: 5 },
    ]);

    expect(stored.map(({ servings }) => servings)).toEqual([[{ name: 'slice', grams: 120 }], []]);
  });

  it('should be refused with too many foods, or when they weigh too much together', async () => {
    const ana = await start('ana');
    const banitsa = await add(ana);
    const slices = (count: number) => Array.from({ length: count }, () => pick(banitsa, 1));

    expect((await save(ana, slices(42))).status).toBe(400);
    const crumbs = Array.from({ length: 51 }, () => pick(banitsa, 1, null));
    expect((await save(ana, crumbs)).status).toBe(400);
    expect((await save(ana, crumbs.slice(1))).status).toBe(200);
    expect((await save(ana, slices(41))).status).toBe(200);
  });
});

describe('the foods of a saved meal', () => {
  it('should follow a changed food, in the same number of servings', async () => {
    const { user, banitsa } = await startWithBreakfast();

    await edit(user, banitsa, {
      ...{ name: 'Light banitsa', calories: 200 },
      servings: [{ name: 'slice', grams: 100 }],
    });

    expect((await list(user))[0].foods[0]).toMatchObject({
      ...{ foodId: banitsa.id, name: 'Light banitsa', calories: 200 },
      ...{ amount: 2, serving: 'slice', grams: 200 },
    });
  });

  it('should be in grams when the food lost the serving', async () => {
    const { user, banitsa, breakfast } = await startWithBreakfast();

    await edit(user, banitsa, { servings: [] });

    expect((await list(user))[0].foods[0]).toMatchObject({
      amount: 240,
      serving: null,
      grams: 240,
    });
    expect(await logged(user, breakfast.id)).toMatchObject({ grams: 440 });
  });

  it('should stay when the food is deleted, with its values from the last save', async () => {
    const { user, banitsa, breakfast } = await startWithBreakfast();

    await remove(user, banitsa.id);

    const [changed] = await list(user);
    expect(changed.foods).toEqual([{ ...breakfast.foods[0], foodId: null }, breakfast.foods[1]]);
    expect((await logged(user, breakfast.id)).nutrients.calories).toBe(767);

    const again = await save(
      user,
      [{ ...changed.foods[0], amount: 1, grams: 5 }],
      { basedOn: changed.revision },
      changed.id,
    );
    expect(await again.json()).toMatchObject({
      foods: [{ ...BANITSA, foodId: null, amount: 1, grams: 120 }],
    });
  });

  it('should not show what became of a food that its owner stopped sharing', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const shared = await add(ana, { shared: true });
    const { foods: before } = await create(boris, [pick(shared)]);

    await edit(ana, shared, { shared: false, name: 'Secret', calories: 1 });

    expect((await list(boris))[0].foods).toEqual([{ ...before[0], foodId: null }]);
  });

  it('should have the corrected copy of a food in place of it', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const shared = await add(ana, { shared: true });
    const { id } = await create(boris, [pick(shared)]);

    const copy = await add(boris, { name: 'My banitsa', calories: 300, copyOf: shared.id });

    expect((await list(boris))[0].foods).toMatchObject([{ foodId: copy.id, name: 'My banitsa' }]);
    expect((await logged(boris, id)).nutrients.calories).toBe(720);
  });
});

describe('logging a saved meal', () => {
  it('should add one entry with the total nutrients', async () => {
    const { user, breakfast } = await startWithBreakfast();

    const entry = await logged(user, breakfast.id);

    expect(entry).toEqual({
      ...{ id: entry.id, meal: 'breakfast', foodId: null, savedMealId: breakfast.id },
      ...{ isSavedMeal: true, name: 'Breakfast', amount: 1, serving: 'portion', grams: 440 },
      servings: [{ name: 'portion', grams: 440 }],
      nutrients: BREAKFAST_NUTRIENTS,
    });
    expect(await readDiary(user)).toEqual([entry]);
  });

  it('should not change past entries when it or its foods change or are deleted', async () => {
    const { user, banitsa, ayran, breakfast } = await startWithBreakfast();
    const entry = await logged(user, breakfast.id);

    await edit(user, banitsa, { calories: 1 });
    await remove(user, ayran.id);
    await save(
      user,
      [pick(banitsa, 9)],
      { basedOn: breakfast.revision, name: 'Other' },
      breakfast.id,
    );
    expect(await readDiary(user)).toEqual([entry]);

    expect((await removeMeal(user, breakfast.id)).status).toBe(204);
    expect((await removeMeal(user, breakfast.id)).status).toBe(204);
    expect(await list(user)).toEqual([]);
    expect(await readDiary(user)).toEqual([{ ...entry, savedMealId: null }]);
  });

  it('should let the portions and the meal be changed, also after it was deleted', async () => {
    const { user, breakfast } = await startWithBreakfast();
    const entry = await logged(user, breakfast.id);
    await removeMeal(user, breakfast.id);

    await change(user, entry.id, { meal: 'dinner', amount: 0.5 });
    const [half] = await readDiary(user);
    expect(half).toMatchObject({ meal: 'dinner', amount: 0.5, grams: 220, isSavedMeal: true });
    expect(half.nutrients).toMatchObject({ calories: 383.5, protein: 12.8, saturatedFat: 8.4 });
    expect(half.nutrients).toMatchObject({ incomplete: BREAKFAST_NUTRIENTS.incomplete });

    await change(user, entry.id, {});
    expect(await readDiary(user)).toEqual([{ ...entry, savedMealId: null }]);
  });

  it('should be refused in grams, or in another serving', async () => {
    const { user, breakfast } = await startWithBreakfast();
    const entry = await logged(user, breakfast.id);

    for (const wrong of [{ amount: 100, serving: null }, { serving: 'slice' }, { amount: 0 }]) {
      expect((await logMeal(user, breakfast.id, wrong)).status).toBe(400);
      expect((await change(user, entry.id, wrong)).status).toBe(400);
    }
    expect(await readDiary(user)).toEqual([entry]);
  });

  it('should be refused for one that does not exist, and with a wrong ID', async () => {
    const ana = await start('ana');

    expect((await logMeal(ana, randomUUID())).status).toBe(404);
    expect((await logMeal(ana, 'breakfast')).status).toBe(400);
  });

  it('should replace a logged food with the same ID, and the other way round', async () => {
    const { user, banitsa, breakfast } = await startWithBreakfast();
    const id = randomUUID();
    await log(user, banitsa.id, {}, id);
    await logMeal(user, breakfast.id, {}, id);
    expect(await readDiary(user)).toMatchObject([{ foodId: null, savedMealId: breakfast.id }]);

    await log(user, banitsa.id, {}, id);

    expect(await readDiary(user)).toMatchObject([
      { foodId: banitsa.id, savedMealId: null, isSavedMeal: false, nutrients: { calories: 697.2 } },
    ]);
    expect((await readDiary(user))[0].nutrients).not.toHaveProperty('incomplete');
  });

  it('should be copied, removed and brought back like other entries', async () => {
    const { user, breakfast } = await startWithBreakfast();
    const entry = await logged(user, breakfast.id);

    await user.send('PUT', `/api/copies/${randomUUID()}`, {
      ...{ userId: user.userId, from: { day: DAY, meal: null } },
      to: { day: '2026-12-29', meal: null },
    });
    const [copied] = await readDiary(user, '2026-12-29');
    expect(copied).toEqual({ ...entry, id: copied.id });

    await user.send('DELETE', `/api/entries/${entry.id}?userId=${user.userId}`);
    expect(await readDiary(user)).toEqual([]);
    const { userId } = user;
    await user.send('POST', `/api/entries/${entry.id}/restore`, { userId });
    expect(await readDiary(user)).toEqual([entry]);
  });

  it('should be refused when its foods got too heavy', async () => {
    const { user, banitsa, breakfast } = await startWithBreakfast();
    await edit(user, banitsa, { servings: [{ name: 'slice', grams: 2500 }] });

    expect((await logMeal(user, breakfast.id)).status).toBe(422);
  });

  it('should list new ones first, then the ones that were logged last', async () => {
    const { user, banitsa, breakfast } = await startWithBreakfast();
    const lunch = await create(user, [pick(banitsa)], { name: 'Lunch' });
    await create(user, [pick(banitsa)], { name: 'New' });
    const names = async () => (await list(user)).map(({ name }) => name);
    expect(await names()).toEqual(['Breakfast', 'Lunch', 'New']);

    await logged(user, breakfast.id);
    await logged(user, lunch.id);

    expect(await names()).toEqual(['New', 'Lunch', 'Breakfast']);
  });
});

describe('creating a saved meal from the diary', () => {
  it('should start with the foods of the meal, as they are now', async () => {
    const ana = await start('ana');
    const [banitsa, ayran] = [await add(ana), await add(ana, AYRAN)];
    await log(ana, banitsa.id, { meal: 'breakfast' });
    await log(ana, ayran.id, { meal: 'breakfast', amount: 200, serving: null });
    await log(ana, ayran.id, { meal: 'dinner', amount: 1, serving: null });
    await edit(ana, banitsa, { calories: 300 });

    const found = await readFromDiary(ana);

    expect(found).toEqual([{ ...pick(banitsa), calories: 300 }, pick(ayran, 200, null)]);
    expect(await readFromDiary(ana, 'lunch')).toEqual([]);
    expect(await readFromDiary(ana, 'breakfast', '2026-12-27')).toEqual([]);
    expect((await create(ana, found)).foods).toEqual(found);
  });

  it('should keep a deleted food as it was logged', async () => {
    const ana = await start('ana');
    const banitsa = await add(ana);
    await log(ana, banitsa.id);
    await remove(ana, banitsa.id);

    const found = await readFromDiary(ana, 'lunch');

    expect(found).toEqual([{ ...pick(banitsa), foodId: null }]);
    expect((await create(ana, found)).foods).toEqual(found);
  });

  it('should list the foods of a logged saved meal, in the portions that were logged', async () => {
    const { user, banitsa, ayran, breakfast } = await startWithBreakfast();
    await logged(user, breakfast.id, { amount: 0.5 });
    await remove(user, ayran.id);
    await removeMeal(user, breakfast.id);

    expect(await readFromDiary(user)).toEqual([
      pick(banitsa, 1),
      { ...pick(ayran, 100, null), foodId: null },
    ]);
  });

  it('should keep a saved meal whose foods an earlier version of the API did not copy', async () => {
    const { user, breakfast } = await startWithBreakfast();
    const { id } = await logged(user, breakfast.id);
    await db
      .update(entries)
      .set({ savedMealId: null, savedMealFoods: null })
      .where(eq(entries.id, id));

    const [food, ...others] = await readFromDiary(user);

    expect(others).toEqual([]);
    expect(food).toMatchObject({ foodId: null, name: 'Breakfast', serving: 'portion', grams: 440 });
    expect((await create(user, [food])).foods).toEqual([food]);
  });

  it('should read an entry in portions that an earlier version of the API changed to grams', async () => {
    const { user, banitsa, ayran, breakfast } = await startWithBreakfast();
    const { id } = await logged(user, breakfast.id);
    await db
      .update(entries)
      .set({ amount: 220, serving: null, grams: 220, calories: 384 })
      .where(eq(entries.id, id));

    expect((await readDiary(user))[0]).toMatchObject({
      ...{ amount: 0.5, serving: 'portion', grams: 220 },
      servings: [{ name: 'portion', grams: 440 }],
    });
    expect(await readFromDiary(user)).toEqual([pick(banitsa, 1), pick(ayran, 100, null)]);
  });

  it.each(['', '?day=2026-12-28', '?day=2026-02-30&meal=lunch', '?day=2026-12-28&meal=brunch'])(
    'should be refused with the query "%s"',
    async (query) => {
      const ana = await start('ana');
      expect((await ana.send('GET', `/api/saved-meals/from-diary${query}`)).status).toBe(400);
    },
  );
});

describe("another user's saved meals", () => {
  it('should not be read, logged, changed or deleted', async () => {
    const { user: ana, breakfast } = await startWithBreakfast();
    const before = await list(ana);
    const boris = await start('boris');
    const own = pick(await add(boris));

    expect(await list(boris)).toEqual([]);
    expect((await logMeal(boris, breakfast.id)).status).toBe(404);
    const changes = { basedOn: breakfast.revision };
    expect((await save(boris, [own], changes, breakfast.id)).status).toBe(404);
    expect((await save(boris, [own], {}, breakfast.id)).status).toBe(409);
    await removeMeal(boris, breakfast.id);

    expect(await list(ana)).toEqual(before);
    expect(await readDiary(boris)).toEqual([]);
  });

  it('should not be reached by naming that user, or from a tab that shows them', async () => {
    const { user: ana, ayran, breakfast } = await startWithBreakfast();
    const boris = await start('boris');
    const { userId } = ana;

    expect((await save(boris, [pick(ayran, 1, null)], { userId })).status).toBe(409);
    expect((await save(boris, [pick(ayran, 1, null)], { userId: undefined })).status).toBe(409);
    expect((await logMeal(boris, breakfast.id, { userId })).status).toBe(409);
    expect((await removeMeal(boris, breakfast.id, userId)).status).toBe(409);

    expect(await list(ana)).toHaveLength(1);
  });

  it('should not list what another user logged', async () => {
    const { user: ana, breakfast } = await startWithBreakfast();
    await logged(ana, breakfast.id);

    expect(await readFromDiary(await start('boris'))).toEqual([]);
  });

  it("should not accept another user's private food, or one that does not exist", async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const [hidden, own, none] = [await add(ana), await add(boris), randomUUID()];
    const guess = { ...pick(own), foodId: hidden.id };

    const response = await save(boris, [guess, pick(own), { ...guess, foodId: none }, guess]);

    expect(response.status).toBe(424);
    expect(await response.json()).toMatchObject({ missing: [hidden.id, none] });
    expect(await list(boris)).toEqual([]);
  });

  it('should need a session and consent', async () => {
    const ana = await start('ana', false);
    const requests = () =>
      Promise.all([
        ana.send('GET', '/api/saved-meals'),
        ana.send('GET', `/api/saved-meals/from-diary?day=${DAY}&meal=lunch`),
        save(ana, []),
        removeMeal(ana, randomUUID()),
      ]).then((responses) => responses.map(({ status }) => status));

    expect(await requests()).toEqual([403, 403, 403, 403]);
    await ana.send('DELETE', '/api/session');
    expect(await requests()).toEqual([401, 401, 401, 401]);
  });

  it('should stay when a user deletes their account, and their own should go', async () => {
    const [{ user: ana, breakfast }, { user: boris }] = [
      await startWithBreakfast('ana'),
      await startWithBreakfast('boris'),
    ];
    await logged(ana, breakfast.id);

    expect((await ana.send('DELETE', `/api/account?userId=${ana.userId}`)).status).toBe(204);

    expect(await db.$count(savedMeals)).toBe(1);
    expect(await list(boris)).toHaveLength(1);
    expect(await db.$count(entries, eq(entries.userId, ana.userId))).toBe(0);
  });
});
