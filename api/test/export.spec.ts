import { randomUUID } from 'node:crypto';
import type { ExportPart, SavedMealFood } from '@calorie-tracker/shared';
import {
  eq,
  getTableColumns,
  getTableName,
  inArray,
  is,
  SQL,
  sql,
  TransactionRollbackError,
} from 'drizzle-orm';
import { PgColumn } from 'drizzle-orm/pg-core';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { type Database, openDatabase } from '../src/db/database';
import {
  copies,
  entries,
  foods,
  goals,
  profiles,
  removedEntries,
  savedMeals,
  sessions,
  users,
  weights,
} from '../src/db/schema';
import { requireEnv } from '../src/env';
import { type ExportedFields, USER_DATA } from '../src/export/user-data';
import { readSite } from '../src/site';
import { createStart, type User } from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const start = createStart(app, fake);

const TIME = new Date('2026-12-28T07:08:09.123Z');
const NUTRIENTS = {
  ...{ calories: 61.125, protein: 3.2, carbs: 4.8, fat: 3.25 },
  ...{ fibre: 0, sugar: null, saturatedFat: 1.9, salt: 0.1 },
};
const EXPORTED_NUTRIENTS = {
  ...{ caloriesKcal: 61.125, proteinG: 3.2, carbsG: 4.8, fatG: 3.25 },
  ...{ fibreG: 0, sugarG: null, saturatedFatG: 1.9, saltG: 0.1 },
};
const SERVINGS = [{ name: 'cup', grams: 240, bg: { one: 'чаша', many: 'чаши' } }];

/** Stores something in every table and column for a user. The texts contain the user's name. */
async function fill(name: string, { userId }: User, sharedFoodId: string) {
  const [ownFoodId, copyFoodId, savedMealId, copyId] = Array.from({ length: 4 }, () =>
    randomUUID(),
  );
  await db
    .update(users)
    .set({
      ...{ consentedAt: TIME, preselectMeal: false, language: 'bg', targetWeight: 70.5 },
      ...{ usdaLookups: 3, usdaLookupsSince: TIME, productLookups: 4, productLookupsSince: TIME },
    })
    .where(eq(users.id, userId));
  await db.update(sessions).set({ expiresAt: new Date('2099-01-02T03:04:05Z') });
  await db.insert(profiles).values({
    ...{ userId, answeredOn: '2026-12-01', sex: 'female', age: 34, height: 171.5 },
    ...{ activity: 'light', aim: 'lose', pace: 15 },
  });
  await db.insert(goals).values([
    { userId, startsOn: '2026-12-01', calories: 2000, protein: 120.5, carbs: 200, fat: 70 },
    {
      ...{ userId, startsOn: '2026-11-01', calories: 1900, protein: 110, carbs: 190, fat: 60 },
      ...{ calculationWeight: 80.4, dismissedOfferWeight: 76.1 },
    },
  ]);
  await db.insert(weights).values([
    { userId, day: '2026-12-02', kilograms: 79.9 },
    { userId, day: '2026-12-01', kilograms: 80 },
  ]);
  await db.insert(foods).values([
    {
      ...{ id: ownFoodId, ownerId: userId, isShared: true, barcode: null },
      ...{ revision: `${name} revision`, name: `A ${name} food`, nameBg: `${name} храна` },
      ...{ otherNames: `${name} words`, ...NUTRIENTS, servings: SERVINGS },
    },
    {
      ...{ id: copyFoodId, ownerId: userId, copyOf: sharedFoodId, barcode: '3800000000011' },
      ...{ isFromOpenFoodFacts: true, name: `B ${name} copy`, ...NUTRIENTS, servings: [] },
    },
  ]);
  const eaten = { nameBg: null, ...NUTRIENTS, servings: SERVINGS, amount: 0.3333333333 };
  const mealFoods: SavedMealFood[] = [
    { foodId: ownFoodId, name: `${name} own`, ...eaten, serving: 'cup', grams: 80.1234567 },
    { foodId: sharedFoodId, name: `${name} other`, ...eaten, serving: null, grams: 0.33333 },
  ];
  await db.insert(savedMeals).values({
    ...{ id: savedMealId, userId, revision: `${name} revision`, name: `${name} meal` },
    ...{ foods: mealFoods, portions: 3, cookedGrams: 650.5 },
  });
  await db.insert(copies).values({
    ...{ id: copyId, userId, fromDay: '2026-12-01', fromMeal: 'lunch' },
    ...{ toDay: '2026-12-02', toMeal: 'dinner', undone: true },
  });
  const entry: Omit<typeof entries.$inferInsert, 'id'> = {
    ...{ userId, day: '2026-12-02', meal: 'dinner', name: `${name} soup`, nameBg: `${name} супа` },
    ...{ amount: 1.5, serving: 'cup', grams: 360, servings: SERVINGS, ...NUTRIENTS },
    copyId,
  };
  await db.insert(entries).values([
    { id: randomUUID(), ...entry, foodId: sharedFoodId },
    { id: randomUUID(), ...entry, day: '2026-12-01', foodId: ownFoodId },
    {
      ...{ id: randomUUID(), ...entry, foodId: null, savedMealId, savedMealFoods: mealFoods },
      ...{ savedMealPortions: 2.123456, savedMealCookedGrams: 400.5 },
    },
  ]);
  await db.insert(removedEntries).values({
    ...{ id: randomUUID(), position: 1, ...entry, foodId: ownFoodId, savedMealId },
    ...{ savedMealFoods: mealFoods, savedMealPortions: 2, savedMealCookedGrams: 1.5 },
  });
  return { ownFoodId, copyFoodId, savedMealId, copyId };
}

const read = (user: User, userId = user.userId, part: number | string = 0) =>
  user.send('GET', `/api/export?userId=${userId}&part=${part}`);

async function readPart(user: User, part = 0): Promise<ExportPart> {
  const response = await read(user, user.userId, part);
  expect(response.status).toBe(200);
  return (await response.json()) as ExportPart;
}

/** The tables that refer to a user, directly or through another table, with their columns. */
async function findUserColumns(database: Pick<Database, 'execute'>): Promise<string[]> {
  const { rows } = await database.execute<{ name: string }>(sql`
    WITH RECURSIVE found AS (
      SELECT 'users'::regclass::oid AS id
      UNION
      SELECT conrelid FROM pg_constraint JOIN found ON found.id = confrelid WHERE contype = 'f'
    )
    SELECT relname || '.' || attname AS name
    FROM found
    JOIN pg_class ON pg_class.oid = found.id
    JOIN pg_attribute ON attrelid = found.id AND attnum > 0 AND NOT attisdropped
  `);
  return rows.map(({ name }) => name).sort();
}

function listColumns(field: unknown): PgColumn[] {
  if (is(field, PgColumn)) {
    return [field];
  }
  return is(field, SQL)
    ? field.queryChunks.flatMap(listColumns)
    : field?.constructor === Object
      ? Object.values(field as ExportedFields).flatMap(listColumns)
      : [];
}

const EXPORTED = Object.values(USER_DATA).flatMap(({ table, fields }) =>
  listColumns(fields)
    .filter((column) => column.table === table)
    .map((column) => `${getTableName(table)}.${column.name}`),
);
const LEFT_OUT = Object.values(USER_DATA).flatMap(({ table, leftOut }) =>
  Object.keys(leftOut).map((key) => `${getTableName(table)}.${getTableColumns(table)[key].name}`),
);

/** Finds the columns with user data that the export does not mention. */
async function findUncovered(database: Pick<Database, 'execute'> = db): Promise<string[]> {
  const covered = [...EXPORTED, ...LEFT_OUT];
  return (await findUserColumns(database)).filter((name) => !covered.includes(name));
}

/** Finds them after a change of the database, which is undone. */
async function findUncoveredAfter(change: SQL): Promise<string[]> {
  let uncovered: string[] = [];
  await db
    .transaction(async (transaction) => {
      await transaction.execute(change);
      uncovered = await findUncovered(transaction);
      transaction.rollback();
    })
    .catch((error: unknown) => {
      if (!(error instanceof TransactionRollbackError)) {
        throw error;
      }
    });
  return uncovered;
}

afterEach(() => vi.restoreAllMocks());

afterAll(() => db.$client.end());

describe('coverage of the export', () => {
  it('should have or leave out every column with user data, and not both', async () => {
    expect(await findUncovered()).toEqual([]);
    expect(LEFT_OUT.filter((name) => EXPORTED.includes(name))).toEqual([]);
  });

  it.each([
    ['a new table', sql`CREATE TABLE added (user_id uuid REFERENCES users)`, 'added.user_id'],
    [
      'a new table that refers to a user through another one',
      sql`CREATE TABLE added (goal_day date, entry_id uuid REFERENCES entries)`,
      'added.goal_day',
    ],
    ['a new column', sql`ALTER TABLE weights ADD COLUMN note text`, 'weights.note'],
  ])('should notice %s', async (_, change, name) => {
    expect(await findUncoveredAfter(change)).toContain(name);
  });
});

describe('GET /api/export', () => {
  let [ana, boris]: User[] = [];
  let anas: Awaited<ReturnType<typeof fill>>;
  let boriss: Awaited<ReturnType<typeof fill>>;

  beforeAll(async () => {
    await db.delete(users);
    ana = await start('ana');
    boris = await start('boris');
    const shared = await Promise.all(
      [ana, boris].map(({ userId }) =>
        db
          .insert(foods)
          .values({
            ...{ ownerId: userId, isShared: true, name: 'Z shared' },
            ...{ ...NUTRIENTS, servings: [] },
          })
          .returning({ id: foods.id }),
      ),
    );
    anas = await fill('ana', ana, shared[1][0].id);
    boriss = await fill('boris', boris, shared[0][0].id);
  });

  afterAll(async () => {
    await db.delete(foods).where(inArray(foods.ownerId, [ana.userId, boris.userId]));
    await db.delete(users);
  });

  it('should return everything that is stored about the user', async () => {
    const { hasMore, file: all } = await readPart(ana);
    const { exportedAt, about, ...file } = all;

    expect(hasMore).toBe(false);
    expect(Math.abs(Date.parse(exportedAt as string) - Date.now())).toBeLessThan(60_000);
    expect(about).toHaveProperty('units');
    const eaten = {
      nameBg: null,
      amount: 0.3333333333,
      per100G: EXPORTED_NUTRIENTS,
      servings: SERVINGS,
    };
    const foodsInOnePortion = [
      {
        ...{ ...eaten, name: 'ana own', serving: 'cup', weightG: 80.1234567 },
        myFoodId: anas.ownFoodId,
      },
      { ...eaten, name: 'ana other', serving: null, weightG: 0.33333, myFoodId: null },
    ];
    const entry = {
      ...{ day: '2026-12-02', meal: 'dinner', name: 'ana soup', nameBg: 'ana супа' },
      ...{ amount: 1.5, serving: 'cup', weightG: 360, nutrients: EXPORTED_NUTRIENTS },
      ...{ servings: SERVINGS, myFoodId: null, savedMeal: null, copyId: anas.copyId },
    };
    const time = '2026-12-28T07:08:09.123Z';
    const food = { otherNames: '', barcode: null, isShared: false, isCorrectedCopy: false };
    expect(file).toEqual({
      format: 'calorie-tracker-export',
      formatVersion: 1,
      account: {
        id: ana.userId,
        googleAccountId: 'ana',
        email: 'ana@example.com',
        consentedAt: time,
      },
      settings: { language: 'bg', preselectMeal: false, targetWeightKg: 70.5 },
      lookups: { usda: { count: 3, since: time }, openFoodFacts: { count: 4, since: time } },
      profile: {
        ...{ answeredOn: '2026-12-01', sex: 'female', ageYears: 34, heightCm: 171.5 },
        ...{ activity: 'light', aim: 'lose', pacePercent: 15 },
      },
      goals: [
        {
          ...{ startsOn: '2026-11-01', caloriesKcal: 1900, proteinG: 110, carbsG: 190, fatG: 60 },
          ...{ calculationWeightKg: 80.4, dismissedOfferWeightKg: 76.1 },
        },
        {
          ...{ startsOn: '2026-12-01', caloriesKcal: 2000, proteinG: 120.5, carbsG: 200, fatG: 70 },
          ...{ calculationWeightKg: null, dismissedOfferWeightKg: null },
        },
      ],
      weights: [
        { day: '2026-12-01', weightKg: 80 },
        { day: '2026-12-02', weightKg: 79.9 },
      ],
      foods: [
        {
          ...{ ...food, id: anas.ownFoodId, name: 'A ana food', nameBg: 'ana храна' },
          ...{ otherNames: 'ana words', isShared: true, isFromOpenFoodFacts: false },
          ...{ per100G: EXPORTED_NUTRIENTS, servings: SERVINGS },
        },
        {
          ...{ ...food, id: anas.copyFoodId, name: 'B ana copy', nameBg: null },
          ...{ barcode: '3800000000011', isCorrectedCopy: true, isFromOpenFoodFacts: true },
          ...{ per100G: EXPORTED_NUTRIENTS, servings: [] },
        },
        {
          ...{ ...food, id: expect.any(String) as string, name: 'Z shared', nameBg: null },
          ...{ isShared: true, isFromOpenFoodFacts: false },
          ...{ per100G: EXPORTED_NUTRIENTS, servings: [] },
        },
      ],
      savedMeals: [
        {
          ...{ id: anas.savedMealId, name: 'ana meal', portions: 3, cookedWeightG: 650.5 },
          foodsInOnePortion,
        },
      ],
      diary: [
        { ...entry, day: '2026-12-01', myFoodId: anas.ownFoodId },
        entry,
        {
          ...entry,
          savedMeal: {
            ...{ id: anas.savedMealId, portions: 2.123456, cookedWeightG: 400.5 },
            foodsInOnePortion,
          },
        },
      ],
      lastRemovedEntry: {
        ...{ ...entry, myFoodId: anas.ownFoodId },
        savedMeal: { id: anas.savedMealId, portions: 2, cookedWeightG: 1.5, foodsInOnePortion },
      },
      copies: [
        {
          ...{ id: anas.copyId, fromDay: '2026-12-01', fromMeal: 'lunch' },
          ...{ toDay: '2026-12-02', toMeal: 'dinner', isUndone: true },
        },
      ],
      signIns: [{ expiresAt: '2099-01-02T03:04:05.000Z' }],
    });
  });

  it('should have nothing of another user, and no secret', async () => {
    const text = await (await read(ana)).text();
    const tokens = await db.select({ hash: sessions.tokenHash }).from(sessions);
    const notOwned = await db
      .select({ id: foods.id })
      .from(foods)
      .where(sql`${foods.ownerId} IS DISTINCT FROM ${ana.userId}`);

    expect(tokens).toHaveLength(2);
    expect(text).not.toContain('boris');
    for (const secret of [
      boris.userId,
      ...Object.values(boriss),
      ...tokens.map(({ hash }) => hash),
      ...notOwned.map(({ id }) => id),
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('should never be cached, and say nothing in the log', async () => {
    const logs = (['log', 'info', 'warn', 'error'] as const).map((name) => vi.spyOn(console, name));
    const { headers } = await read(ana);

    expect(headers.get('Cache-Control')).toBe('no-store');
    expect(headers.get('Content-Type')).toBe('application/json');
    for (const log of logs) {
      expect(log).not.toHaveBeenCalled();
    }
  });

  it('should send long lists in parts, each row once and in order', async () => {
    const mira = await start('mira');
    const rows = Array.from({ length: 1000 }, (_, index) => ({
      ...{ id: randomUUID(), userId: mira.userId, day: '2026-12-02', meal: 'lunch' as const },
      ...{ name: `Food ${index}`, amount: 1, grams: 1, ...NUTRIENTS },
    }));
    await db.insert(entries).values(rows);
    const parts = [await readPart(mira), await readPart(mira, 1), await readPart(mira, 2)];
    const diary = parts.flatMap(({ file }) => file['diary'] as { name: string }[]);

    expect(parts.map(({ hasMore }) => hasMore)).toEqual([true, false, false]);
    expect(diary.map(({ name }) => name)).toEqual(rows.map(({ name }) => name));
  });

  it('should have fewer entries in a part when they have many foods', async () => {
    const lena = await start('lena');
    const food: SavedMealFood = {
      ...{ foodId: null, name: 'Rice', nameBg: null, ...NUTRIENTS, servings: [] },
      ...{ amount: 1, serving: null, grams: 1 },
    };
    const rows = Array.from({ length: 30 }, (_, index) => ({
      ...{ id: randomUUID(), userId: lena.userId, day: '2026-12-02', meal: 'lunch' as const },
      ...{ name: `Meal ${index}`, amount: 1, grams: 1, ...NUTRIENTS },
      savedMealFoods: Array.from({ length: 49 }, () => food),
    }));
    await db.insert(entries).values(rows);
    const parts = await Promise.all([0, 1, 2, 3].map((part) => readPart(lena, part)));
    const diaries = parts.map(({ file }) => file['diary'] as { name: string }[]);

    expect(diaries.map(({ length }) => length)).toEqual([10, 10, 10, 0]);
    expect(diaries.flat().map(({ name }) => name)).toEqual(rows.map(({ name }) => name));
    expect(parts.map(({ hasMore }) => hasMore)).toEqual([true, true, false, false]);
  });

  it('should tell when the data changed between two parts', async () => {
    const olga = await start('olga');
    const day = { userId: olga.userId, day: '2026-12-01' };
    const { state } = await readPart(olga);
    expect((await readPart(olga, 1)).state).toBe(state);

    const states = [state];
    for (const change of [
      () => db.insert(weights).values({ ...day, kilograms: 80 }),
      () => db.update(weights).set({ kilograms: 81 }).where(eq(weights.userId, olga.userId)),
      () => db.delete(weights).where(eq(weights.userId, olga.userId)),
      () => db.update(users).set({ targetWeight: 70 }).where(eq(users.id, olga.userId)),
    ]) {
      await change();
      states.push((await readPart(olga)).state);
    }

    expect(states[3]).toBe(state);
    expect(new Set(states).size).toBe(4);
    await db.update(users).set({ targetWeight: 70 }).where(eq(users.id, ana.userId));
    expect((await readPart(olga)).state).toBe(states[4]);
    await db.update(users).set({ targetWeight: 70.5 }).where(eq(users.id, ana.userId));
  });

  it('should be empty lists for a new user', async () => {
    expect((await readPart(await start('vera'))).file).toMatchObject({
      settings: { language: null, preselectMeal: true, targetWeightKg: null },
      profile: null,
      goals: [],
      weights: [],
      foods: [],
      savedMeals: [],
      diary: [],
      lastRemovedEntry: null,
      copies: [],
    });
  });

  it('should refuse visitors, users without consent, and a tab that shows another user', async () => {
    const response = await app.request('https://calories.test/api/export');

    expect(response.status).toBe(401);
    expect((await read(await start('nina', false))).status).toBe(403);
    expect((await read(ana, boris.userId)).status).toBe(409);
    expect((await read(ana, '')).status).toBe(409);
  });

  it.each(['-1', '1.5', 'x', '1234567'])('should refuse the part %s', async (part) => {
    expect((await read(ana, ana.userId, part)).status).toBe(400);
  });
});
