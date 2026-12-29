import { randomUUID } from 'node:crypto';
import {
  type DayTotals,
  type DayTotalsResponse,
  MEALS,
  roundTo,
  totalNutrients,
} from '@calorie-tracker/shared';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { goals, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { add, createStart, DAY, log, readDiary, type User } from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const start = createStart(app, fake);
/** So that few macros are not refused for more fibre, sugar or saturated fat. */
const UNKNOWN = { fibre: null, sugar: null, saturatedFat: null, salt: null };
const GOALS = { calories: 2000, protein: 120.5, carbs: 200, fat: 70 };

const request = (user: User, from: string, to: string) =>
  user.send('GET', `/api/day-totals?from=${from}&to=${to}`);

async function read(user: User, from = DAY, to = from): Promise<readonly DayTotals[]> {
  const response = await request(user, from, to);
  expect(response.status).toBe(200);
  return ((await response.json()) as DayTotalsResponse).days;
}

beforeEach(async () => {
  await db.delete(users);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DAY}T12:00:00Z`) });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.delete(users);
  await db.$client.end();
});

describe('day totals', () => {
  it('should have every day in order, and only those', async () => {
    const user = await start('ana');
    const { id } = await add(user);
    for (const day of ['2026-12-25', '2026-12-26', '2026-12-28', '2026-12-29']) {
      expect((await log(user, id, { day })).status).toBe(200);
    }

    const days = await read(user, '2026-12-26', '2026-12-28');

    expect(days.map(({ day, eaten }) => [day, eaten !== null])).toEqual([
      ['2026-12-26', true],
      ['2026-12-27', false],
      ['2026-12-28', true],
    ]);
  });

  it('should add up entries as each is shown', async () => {
    const user = await start('ana');
    // In 100 g: 100.5 kcal and 1.25 g of protein, so 101 kcal and 1.3 g are shown.
    const { id } = await add(user, {
      ...{ calories: 100.5, protein: 1.25, carbs: 0.04, fat: 0.05 },
      ...UNKNOWN,
    });
    for (const meal of ['breakfast', 'snacks', 'snacks']) {
      await log(user, id, { meal, amount: 100, serving: null });
    }

    const [{ eaten }] = await read(user);

    expect(eaten).toEqual({ calories: 303, protein: 3.9, carbs: 0, fat: 0.3 });
  });

  it('should be the same as on Today', async () => {
    const user = await start('ana');
    for (const [index, meal] of MEALS.entries()) {
      const { id } = await add(user, {
        name: `Food ${index}`,
        calories: roundTo(77.77 + index * 31.41, 2),
        protein: roundTo(3.35 + index, 2),
        carbs: 7.05,
        fat: 1.95,
        ...UNKNOWN,
      });
      for (const amount of [33.3, 12.5, 150.1]) {
        await log(user, id, { meal, amount, serving: null });
      }
    }

    const { calories, protein, carbs, fat } = totalNutrients(
      (await readDiary(user)).map(({ nutrients }) => nutrients),
    );

    expect((await read(user))[0].eaten).toEqual({ calories, protein, carbs, fat });
  });

  it('should tell a day with 0 kcal from one whose entries were removed', async () => {
    const user = await start('ana');
    const { id } = await add(user, {
      ...{ name: 'Water', calories: 0, protein: 0, carbs: 0, fat: 0 },
      ...UNKNOWN,
    });
    const entryId = randomUUID();
    await log(user, id, {}, entryId);
    expect((await read(user))[0].eaten).toEqual({ calories: 0, protein: 0, carbs: 0, fat: 0 });

    const removal = await user.send('DELETE', `/api/entries/${entryId}?userId=${user.userId}`);
    expect(removal.status).toBeLessThan(300);

    expect((await read(user))[0].eaten).toBeNull();
  });

  it('should have the goals that applied on each day', async () => {
    const user = await start('ana');
    const { userId } = user;
    const later = { ...GOALS, calories: 2200 };
    await db.insert(goals).values([
      { userId, startsOn: '2026-12-26', ...GOALS },
      { userId, startsOn: '2026-12-28', ...later },
    ]);

    const days = await read(user, '2026-12-25', '2026-12-29');
    expect(days.map((day) => day.goals)).toEqual([null, GOALS, GOALS, later, later]);

    // Also when they started before the first day.
    expect((await read(user, '2026-12-27'))[0].goals).toEqual(GOALS);
  });

  it('should only have what the user logged, and the own goals', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const { id } = await add(ana);
    await log(ana, id);
    await db.insert(goals).values({ userId: ana.userId, startsOn: DAY, ...GOALS });

    expect(await read(boris)).toEqual([{ day: DAY, eaten: null, goals: null }]);
    expect((await read(ana))[0]).toMatchObject({ eaten: { calories: 697 }, goals: GOALS });
  });

  it('should need consent', async () => {
    const user = await start('ana', false);

    expect((await request(user, DAY, DAY)).status).toBe(403);
  });

  it.each([
    ['2026-09-29', '2026-12-28', 200],
    ['2026-09-28', '2026-12-28', 400],
    ['2026-12-29', '2026-12-28', 400],
    ['yesterday', '2026-12-28', 400],
    ['2026-12-28', '', 400],
  ])('should answer from "%s" to "%s" with %s', async (from, to, status) => {
    expect((await request(await start('ana'), from, to)).status).toBe(status);
  });

  it('should be fast with years of entries', async () => {
    const user = await start('ana');
    const { id } = await add(user);
    await log(user, id);
    await db.execute(sql`
      INSERT INTO entries (id, user_id, day, meal, name, amount, serving, grams, calories, protein, carbs, fat)
      SELECT gen_random_uuid(), user_id, day - days, meal, name, amount, serving, grams, calories, protein, carbs, fat
      FROM entries, generate_series(1, 730) AS days, generate_series(1, 12)
    `);

    const startedAt = performance.now();
    const found = await read(user, '2026-09-29', '2026-12-28');

    expect(performance.now() - startedAt).toBeLessThan(500);
    expect(found.every(({ eaten }) => eaten !== null)).toBe(true);
  });
});
