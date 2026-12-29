import type { WeightsResponse } from '@calorie-tracker/shared';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { goals, users, weights } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';
import { createStart, type User } from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const start = createStart(app, fake);
const TODAY = '2026-12-28';

function setTime(now: string): void {
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
}

async function save(user: User, day: string, changes: object): Promise<number> {
  const body = { userId: user.userId, ...changes };
  return (await user.send('PUT', `/api/weights/${day}`, body)).status;
}

async function saveTarget(user: User, changes: object): Promise<number> {
  const body = { userId: user.userId, ...changes };
  return (await user.send('PUT', '/api/target-weight', body)).status;
}

async function read(user: User, from = '2026-01-01'): Promise<Omit<WeightsResponse, 'userId'>> {
  const response = await user.send('GET', `/api/weights?from=${from}`);
  expect(response.status).toBe(200);
  const { userId, ...stored } = (await response.json()) as WeightsResponse;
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

afterAll(() => db.$client.end());

describe('weights', () => {
  it('should be missing until the first one, and then be in the order of their days', async () => {
    const user = await start('ana');
    expect(await read(user)).toEqual({ weights: [], targetWeight: null });

    expect(await save(user, TODAY, { kilograms: 82.4 })).toBe(204);
    expect(await save(user, '2026-12-01', { kilograms: 83 })).toBe(204);

    expect((await read(user)).weights).toEqual([
      { day: '2026-12-01', kilograms: 83 },
      { day: TODAY, kilograms: 82.4 },
    ]);
  });

  it('should only be read from the wanted day on', async () => {
    const user = await start('ana');
    await save(user, '2026-12-01', { kilograms: 83 });
    await save(user, '2026-12-02', { kilograms: 82 });

    expect((await read(user, '2026-12-02')).weights).toEqual([
      { day: '2026-12-02', kilograms: 82 },
    ]);
  });

  it('should be replaced when logged again on the same day', async () => {
    const user = await start('ana');
    await save(user, TODAY, { kilograms: 82.4 });
    await save(user, TODAY, { kilograms: 81.9 });

    expect((await read(user)).weights).toEqual([{ day: TODAY, kilograms: 81.9 }]);
  });

  it('should be stored once when sent twice at the same moment', async () => {
    const user = await start('ana');

    const twice = [1, 2].map(() => save(user, TODAY, { kilograms: 82.4 }));

    expect(await Promise.all(twice)).toEqual([204, 204]);
    expect(await db.$count(weights)).toBe(1);
  });

  it('should be kept exactly as entered', async () => {
    const user = await start('ana');
    for (const kilograms of [20, 20.1, 99.9, 500]) {
      await save(user, TODAY, { kilograms });

      expect((await read(user)).weights[0].kilograms).toBe(kilograms);
    }
  });

  it('should not change the goals', async () => {
    const user = await start('ana');
    const values = { calories: 2000, protein: 150, carbs: 200, fat: 66.7 };
    await user.send('PUT', '/api/goals', { userId: user.userId, day: TODAY, ...values });
    const before = await db.select().from(goals);

    await save(user, TODAY, { kilograms: 60 });
    await saveTarget(user, { kilograms: 55 });

    expect(await db.select().from(goals)).toEqual(before);
  });

  it.each([
    // Just before and after midnight in Sofia.
    ['2026-12-28T21:59:59Z', '2026-12-28', 204],
    ['2026-12-28T22:00:00Z', '2026-12-29', 204],
    // The first place on Earth to change the date.
    ['2026-12-28T09:59:59Z', '2026-12-29', 400],
    ['2026-12-28T10:00:00Z', '2026-12-29', 204],
    // The last 3 months.
    ['2026-12-28T12:00:00Z', '2026-09-29', 204],
    ['2026-12-28T12:00:00Z', '2026-09-28', 400],
  ])('should at %s answer a weight of %s with %s', async (now, day, status) => {
    setTime(now);
    const user = await start('ana');

    expect(await save(user, day, { kilograms: 82.4 })).toBe(status);
    expect(await db.$count(weights)).toBe(status === 204 ? 1 : 0);
  });

  it.each([0, -82, 19.9, 500.1, 1e300, 82.45, '82', '82,4', true, [82], undefined])(
    'should be refused with %j',
    async (kilograms) => {
      const user = await start('ana');
      await save(user, TODAY, { kilograms: 80 });

      expect(await save(user, TODAY, { kilograms })).toBe(400);
      expect(await saveTarget(user, { kilograms })).toBe(400);

      expect(await read(user)).toEqual({
        weights: [{ day: TODAY, kilograms: 80 }],
        targetWeight: null,
      });
    },
  );

  it.each(['today', '2026-02-30'])('should be refused for the day %s', async (day) => {
    const user = await start('ana');

    expect(await save(user, day, { kilograms: 82.4 })).toBe(400);
    expect(await save(user, day, { kilograms: null, shown: 82.4 })).toBe(400);
    expect((await user.send('GET', `/api/weights?from=${day}`)).status).toBe(400);
  });

  it('should not appear in the log when the database fails', async () => {
    const user = await start('ana');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.$client.query('ALTER TABLE weights RENAME TO weights_away');
    try {
      expect(await save(user, TODAY, { kilograms: 82.4 })).toBe(500);
    } finally {
      await db.$client.query('ALTER TABLE weights_away RENAME TO weights');
    }

    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain('82.4');
  });
});

describe('removing a weight', () => {
  it('should remove only that day, also when repeated', async () => {
    const user = await start('ana');
    await save(user, '2026-12-27', { kilograms: 82.4 });
    await save(user, TODAY, { kilograms: 82.4 });

    expect(await save(user, TODAY, { kilograms: null, shown: 82.4 })).toBe(204);
    expect(await save(user, TODAY, { kilograms: null, shown: 82.4 })).toBe(204);

    expect((await read(user)).weights).toEqual([{ day: '2026-12-27', kilograms: 82.4 }]);
  });

  it('should keep a weight that was changed on another device', async () => {
    const user = await start('ana');
    await save(user, TODAY, { kilograms: 81 });

    expect(await save(user, TODAY, { kilograms: null, shown: 82.4 })).toBe(412);
    expect(await save(user, TODAY, { kilograms: null })).toBe(400);

    expect((await read(user)).weights).toEqual([{ day: TODAY, kilograms: 81 }]);
  });
});

describe('bringing a weight back', () => {
  const RESTORED = { kilograms: 82.4, onlyIfMissing: true };

  it('should work after the removal, also when repeated', async () => {
    const user = await start('ana');

    expect(await save(user, TODAY, RESTORED)).toBe(204);
    expect(await save(user, TODAY, RESTORED)).toBe(204);

    expect((await read(user)).weights).toEqual([{ day: TODAY, kilograms: 82.4 }]);
  });

  it('should keep a weight that was logged since on another device', async () => {
    const user = await start('ana');
    await save(user, TODAY, { kilograms: 81 });

    expect(await save(user, TODAY, RESTORED)).toBe(412);

    expect((await read(user)).weights).toEqual([{ day: TODAY, kilograms: 81 }]);
  });
});

describe('the target weight', () => {
  it('should be set, changed and removed', async () => {
    const user = await start('ana');
    for (const kilograms of [75.5, 74, null, null]) {
      expect(await saveTarget(user, { kilograms })).toBe(204);
      expect((await read(user)).targetWeight).toBe(kilograms);
    }
  });
});

describe("another user's weights", () => {
  it('should not be read, changed or removed', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    await save(ana, TODAY, { kilograms: 60 });
    await saveTarget(ana, { kilograms: 58 });
    expect(await read(boris)).toEqual({ weights: [], targetWeight: null });

    expect(await save(boris, TODAY, { kilograms: null, shown: 60 })).toBe(204);
    await save(boris, TODAY, { kilograms: 90 });
    await saveTarget(boris, { kilograms: 85 });
    await saveTarget(boris, { kilograms: null });

    expect(await read(ana)).toEqual({ weights: [{ day: TODAY, kilograms: 60 }], targetWeight: 58 });
  });

  it('should not be changed by naming that user, or from a tab that still shows them', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    await save(ana, TODAY, { kilograms: 60 });

    for (const userId of [ana.userId, undefined]) {
      expect(await save(boris, TODAY, { userId, kilograms: 90 })).toBe(409);
      expect(await save(boris, TODAY, { userId, kilograms: null, shown: 60 })).toBe(409);
      expect(await saveTarget(boris, { userId, kilograms: 90 })).toBe(409);
    }

    expect(await read(ana)).toEqual({
      weights: [{ day: TODAY, kilograms: 60 }],
      targetWeight: null,
    });
    expect(await read(boris)).toEqual({ weights: [], targetWeight: null });
  });

  it('should stay when a user removes their account, and their own should go', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    await save(ana, TODAY, { kilograms: 60 });
    await saveTarget(ana, { kilograms: 58 });
    await save(boris, TODAY, { kilograms: 90 });

    await ana.send('DELETE', `/api/account?userId=${ana.userId}`);

    expect(await db.select().from(weights)).toEqual([
      { userId: boris.userId, day: TODAY, kilograms: 90 },
    ]);
    expect(await read(await start('ana'))).toEqual({ weights: [], targetWeight: null });
  });

  it('should not be read or changed without consent', async () => {
    const user = await start('ana', false);

    expect((await user.send('GET', `/api/weights?from=${TODAY}`)).status).toBe(403);
    expect(await save(user, TODAY, { kilograms: 60 })).toBe(403);
    expect(await saveTarget(user, { kilograms: 60 })).toBe(403);
  });

  it('should not be read or changed without a session', async () => {
    const visitor = createBrowser(app);
    const put = { method: 'PUT', body: '{}' };

    expect((await visitor.request(`/api/weights?from=${TODAY}`)).status).toBe(401);
    expect((await visitor.request(`/api/weights/${TODAY}`, put)).status).toBe(401);
    expect((await visitor.request('/api/target-weight', put)).status).toBe(401);
  });
});
