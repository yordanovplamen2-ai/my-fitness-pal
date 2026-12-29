import type { GoalWizardResponse } from '@calorie-tracker/shared';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { goals, profiles, users, weights } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';
import { createStart, type User } from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const start = createStart(app, fake);
const TODAY = '2026-12-28';
const GOALS = { calories: 2207, protein: 144, carbs: 242.2, fat: 73.6 };
const PROFILE = {
  sex: 'male',
  age: 30,
  height: 180.5,
  activity: 'moderate',
  aim: 'lose',
  pace: 20,
};
const ANSWERS = { ...PROFILE, weight: 80.4 };
const TEEN_PROFILE = {
  sex: 'female',
  age: 16,
  height: 161.6,
  activity: 'teenActive',
  aim: 'maintain',
  pace: null,
};
const TEEN_ANSWERS = { ...TEEN_PROFILE, weight: 60 };

function setTime(now: string): void {
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
}

async function save(user: User, answers?: unknown, changes: object = {}): Promise<number> {
  const body = { userId: user.userId, day: TODAY, ...GOALS, answers, ...changes };
  return (await user.send('PUT', '/api/goals', body)).status;
}

async function logWeight(user: User, day: string, kilograms: number): Promise<void> {
  const body = { userId: user.userId, kilograms };
  expect((await user.send('PUT', `/api/weights/${day}`, body)).status).toBe(204);
}

async function read(user: User): Promise<Omit<GoalWizardResponse, 'userId'>> {
  const response = await user.send('GET', '/api/goal-wizard');
  expect(response.status).toBe(200);
  const { userId, ...stored } = (await response.json()) as GoalWizardResponse;
  expect(userId).toBe(user.userId);
  return stored;
}

beforeEach(async () => {
  await db.delete(users);
  setTime('2026-12-28T12:00:00Z');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.delete(users);
  await db.$client.end();
});

describe('the goal wizard', () => {
  it('should start without answers', async () => {
    expect(await read(await start('ana'))).toEqual({ profile: null, weight: null });
  });

  it('should save the goals with their weight, and keep the answers', async () => {
    const user = await start('ana');

    expect(await save(user, ANSWERS)).toBe(204);

    expect(await db.select().from(goals)).toEqual([
      {
        userId: user.userId,
        startsOn: TODAY,
        ...GOALS,
        calculationWeight: 80.4,
        dismissedOfferWeight: null,
      },
    ]);
    expect(await db.select().from(profiles)).toEqual([
      { userId: user.userId, answeredOn: TODAY, ...PROFILE },
    ]);
    expect(await read(user)).toEqual({
      profile: PROFILE,
      weight: { day: TODAY, kilograms: 80.4 },
    });
  });

  it('should save the goals and answers of a user aged 14 to 17', async () => {
    const user = await start('ana');

    expect(await save(user, TEEN_ANSWERS)).toBe(204);

    expect(await db.select().from(goals)).toMatchObject([{ ...GOALS, calculationWeight: 60 }]);
    expect(await read(user)).toEqual({
      profile: TEEN_PROFILE,
      weight: { day: TODAY, kilograms: 60 },
    });
  });

  it.each([
    [{ age: 13 }],
    [{ age: 18 }],
    [{ aim: 'lose', pace: 10 }],
    [{ aim: 'gain', pace: 5 }],
    [{ aim: 'lose' }],
    [{ pace: 10 }],
    [{ activity: 'active' }],
    [{ weight: 250.1 }],
  ])('should refuse the answers of a teenager with %j, and store nothing', async (wrong) => {
    const user = await start('ana');

    expect(await save(user, { ...TEEN_ANSWERS, ...wrong })).toBe(400);

    expect([await db.$count(goals), await db.$count(profiles)]).toEqual([0, 0]);
  });

  it('should let a user aged 14 to 17 enter goals by hand', async () => {
    const user = await start('ana');
    await save(user, TEEN_ANSWERS);

    expect(await save(user, undefined, { calories: 1900 })).toBe(204);

    expect(await db.select().from(goals)).toMatchObject([
      { calories: 1900, calculationWeight: null },
    ]);
  });

  it('should save goals that the user changed', async () => {
    const user = await start('ana');

    expect(await save(user, ANSWERS, { calories: 2300 })).toBe(204);

    expect(await db.select().from(goals)).toMatchObject([
      { calories: 2300, calculationWeight: 80.4 },
    ]);
  });

  it('should save once when sent twice at the same moment', async () => {
    const user = await start('ana');

    const twice = [1, 2].map(() => save(user, ANSWERS));

    expect(await Promise.all(twice)).toEqual([204, 204]);
    expect([await db.$count(goals), await db.$count(profiles)]).toEqual([1, 1]);
  });

  it('should replace the answers, and keep the goals of earlier days', async () => {
    const user = await start('ana');
    await save(user, ANSWERS);
    setTime('2026-12-30T12:00:00Z');

    const answers = { ...ANSWERS, age: 31, aim: 'maintain', pace: null, weight: 78 };
    expect(await save(user, answers, { day: '2026-12-30', calories: 2700 })).toBe(204);

    expect(await db.select().from(goals).orderBy(goals.startsOn)).toMatchObject([
      { startsOn: TODAY, calories: 2207, calculationWeight: 80.4 },
      { startsOn: '2026-12-30', calories: 2700, calculationWeight: 78 },
    ]);
    expect(await db.select().from(profiles)).toMatchObject([
      { answeredOn: '2026-12-30', age: 31, aim: 'maintain', pace: null },
    ]);
  });

  it('should keep the answers when goals by hand replace the calculated ones', async () => {
    const user = await start('ana');
    await save(user, ANSWERS);

    expect(await save(user)).toBe(204);

    expect(await db.select().from(goals)).toMatchObject([{ calculationWeight: null }]);
    expect(await read(user)).toEqual({ profile: PROFILE, weight: null });
  });

  it('should not log the weight, or replace a logged one', async () => {
    const user = await start('ana');
    await save(user, ANSWERS);
    expect(await db.$count(weights)).toBe(0);

    await logWeight(user, TODAY, 82);
    await save(user, ANSWERS);

    expect(await db.select().from(weights)).toMatchObject([{ day: TODAY, kilograms: 82 }]);
  });

  it('should start with the latest weight, and with the logged one on the same day', async () => {
    const user = await start('ana');
    await logWeight(user, '2026-12-01', 84);
    await logWeight(user, '2026-12-20', 83);
    expect((await read(user)).weight).toEqual({ day: '2026-12-20', kilograms: 83 });

    await save(user, ANSWERS);
    expect((await read(user)).weight).toEqual({ day: TODAY, kilograms: 80.4 });

    await logWeight(user, TODAY, 82);
    expect((await read(user)).weight).toEqual({ day: TODAY, kilograms: 82 });
  });

  it('should start with the age today', async () => {
    const user = await start('ana');
    await save(user, TEEN_ANSWERS);

    await db.update(profiles).set({ answeredOn: '2025-12-30' });
    expect((await read(user)).profile).toMatchObject({ age: 16 });
    await db.update(profiles).set({ answeredOn: '2024-12-28' });
    expect((await read(user)).profile).toMatchObject({ age: 18, activity: 'teenActive' });
  });

  it.each([
    [{ age: 17 }],
    [{ age: 14 }],
    [{ age: 0 }],
    [{ age: 101 }],
    [{ age: '30' }],
    [{ age: undefined }],
    [{ height: 1.8 }],
    [{ height: -180 }],
    [{ height: 180.55 }],
    [{ height: 1e300 }],
    [{ weight: 0 }],
    [{ weight: 300.1 }],
    [{ weight: '80,4' }],
    [{ weight: undefined }],
    [{ sex: 'other' }],
    [{ activity: 'none' }],
    [{ aim: 'win' }],
    [{ pace: 50 }],
    [{ pace: null }],
  ])('should refuse the answers with %j, and store nothing', async (wrong) => {
    const user = await start('ana');

    expect(await save(user, { ...ANSWERS, ...wrong })).toBe(400);

    expect([await db.$count(goals), await db.$count(profiles)]).toEqual([0, 0]);
  });

  it('should refuse goals to lose weight when it is low for the height, and store nothing', async () => {
    const user = await start('ana');

    expect(await save(user, { ...ANSWERS, height: 200, weight: 73.9 })).toBe(400);

    expect([await db.$count(goals), await db.$count(profiles)]).toEqual([0, 0]);
  });

  it.each([
    [{ weight: 74 }],
    [{ weight: 73.9, aim: 'maintain', pace: null }],
    [{ weight: 73.9, aim: 'gain', pace: 5 }],
  ])('should save the goals with %j at 200 cm', async (changes) => {
    const user = await start('ana');

    expect(await save(user, { ...ANSWERS, height: 200, ...changes })).toBe(204);

    expect(await db.select().from(goals)).toMatchObject([{ calculationWeight: changes.weight }]);
  });

  it('should save goals by hand when the weight is low for the height', async () => {
    const user = await start('ana');
    await save(user, { ...ANSWERS, height: 200, weight: 73.9, aim: 'maintain', pace: null });

    expect(await save(user, undefined, { calories: 1900 })).toBe(204);

    expect(await db.select().from(goals)).toMatchObject([
      { calories: 1900, calculationWeight: null },
    ]);
  });

  it.each([null, [], 'answers', {}])('should refuse %j as answers', async (answers) => {
    expect(await save(await start('ana'), answers)).toBe(400);
  });

  it('should store all or nothing, and log no answers when the database fails', async () => {
    const user = await start('ana');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.$client.query('ALTER TABLE profiles RENAME TO profiles_away');
    try {
      expect(await save(user, ANSWERS)).toBe(500);
    } finally {
      await db.$client.query('ALTER TABLE profiles_away RENAME TO profiles');
    }

    expect(await db.$count(goals)).toBe(0);
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/80\.4|180\.5|moderate/);
  });
});

describe("another user's answers", () => {
  it('should not be read or changed', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    await save(ana, ANSWERS);
    expect(await read(boris)).toEqual({ profile: null, weight: null });

    await save(boris, { ...ANSWERS, age: 50, weight: 90 });
    expect(await save(boris, ANSWERS, { userId: ana.userId })).toBe(409);

    expect(await read(ana)).toEqual({
      profile: PROFILE,
      weight: { day: TODAY, kilograms: 80.4 },
    });
  });

  it('should stay when a user removes their account, and their own should go', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    await save(ana, ANSWERS);
    await save(boris, ANSWERS);

    await ana.send('DELETE', `/api/account?userId=${ana.userId}`);

    expect(await db.select().from(profiles)).toMatchObject([{ userId: boris.userId }]);
  });

  it('should not be read or changed without consent or a session', async () => {
    const user = await start('ana', false);
    expect((await user.send('GET', '/api/goal-wizard')).status).toBe(403);
    expect(await save(user, ANSWERS)).toBe(403);

    expect((await createBrowser(app).request('/api/goal-wizard')).status).toBe(401);
  });
});
