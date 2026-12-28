import { randomUUID } from 'node:crypto';
import {
  type DiaryPart,
  type EntriesResponse,
  type Entry,
  MAX_COPIED_ENTRIES,
  type SessionResponse,
} from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { copies, entries, foods, removedEntries, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const ANA = { sub: '1001', email: 'ana@example.com' };
const BORIS = { sub: '1002', email: 'boris@example.com' };
const TODAY = '2026-12-28';
const TOMORROW = '2026-12-29';
const BREAKFAST: DiaryPart = { day: TODAY, meal: 'breakfast' };
const DINNER_TOMORROW: DiaryPart = { day: TOMORROW, meal: 'dinner' };
const DAY: DiaryPart = { day: TODAY, meal: null };
const NEXT_DAY: DiaryPart = { day: TOMORROW, meal: null };
const SOUP = {
  isFromUsda: true,
  name: 'Test soup',
  calories: 89,
  protein: 1.09,
  carbs: 22.84,
  fat: 0.33,
  fibre: 2.6,
  sugar: null,
  saturatedFat: 0.112,
  salt: 0.003,
  servings: [{ name: 'bowl', grams: 118 }],
};

interface User {
  readonly browser: ReturnType<typeof createBrowser>;
  readonly userId: string;
}

let soupId: string;

function send({ browser }: User, method: string, path: string, body: unknown) {
  return browser.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function start(account = ANA): Promise<User> {
  const browser = createBrowser(app);
  await browser.signIn(fake, account);
  const { userId } = (await (await browser.request('/api/session')).json()) as SessionResponse;
  const user = { browser, userId };
  await send(user, 'POST', '/api/consent', { userId, storeHealthData: true, atLeast14: true });
  return user;
}

async function log(user: User, changes: object = {}): Promise<Entry> {
  const response = await send(user, 'PUT', `/api/entries/${randomUUID()}`, {
    userId: user.userId,
    ...BREAKFAST,
    foodId: soupId,
    amount: 1,
    serving: 'bowl',
    ...changes,
  });
  expect(response.status).toBe(200);
  return (await response.json()) as Entry;
}

async function read({ browser }: User, day = TODAY): Promise<readonly Entry[]> {
  const response = await browser.request(`/api/entries?day=${day}`);
  return ((await response.json()) as EntriesResponse).entries;
}

async function copy(
  user: User,
  from: unknown,
  to: unknown,
  id: string = randomUUID(),
  userId: string | undefined = user.userId,
): Promise<number> {
  return (await send(user, 'PUT', `/api/copies/${id}`, { userId, from, to })).status;
}

async function undo({ browser, userId }: User, id: string, shown = userId): Promise<number> {
  const path = `/api/copies/${id}?userId=${shown}`;
  return (await browser.request(path, { method: 'DELETE' })).status;
}

async function remove({ browser, userId }: User, id: string): Promise<void> {
  await browser.request(`/api/entries/${id}?userId=${userId}`, { method: 'DELETE' });
}

async function restore(user: User, id: string): Promise<number> {
  return (await send(user, 'POST', `/api/entries/${id}/restore`, { userId: user.userId })).status;
}

/** Logs many entries at once, straight to the database. */
async function fill({ userId }: User, count: number): Promise<void> {
  const { servings, name, ...nutrients } = SOUP;
  const row = { userId, ...BREAKFAST, meal: 'breakfast' as const, foodId: soupId, name, servings };
  await db.insert(entries).values(
    Array.from({ length: count }, (_, index) => ({
      ...row,
      ...nutrients,
      id: randomUUID(),
      amount: index + 1,
      grams: index + 1,
    })),
  );
}

const amounts = (day: readonly Entry[]) => day.map(({ amount }) => amount);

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

describe('copying a meal', () => {
  it('should add its entries to a meal on another day, in their order', async () => {
    const ana = await start();
    const there = await log(ana, { ...DINNER_TOMORROW, amount: 9 });
    const first = await log(ana, { amount: 2 });
    await log(ana, { meal: 'lunch', amount: 7 });
    const second = await log(ana, { amount: 150.5, serving: null });
    const before = await read(ana);

    expect(await copy(ana, BREAKFAST, DINNER_TOMORROW)).toBe(204);

    const id = expect.any(String) as string;
    const after = await read(ana, TOMORROW);
    expect(after).toEqual([
      there,
      { ...first, id, meal: 'dinner' },
      { ...second, id, meal: 'dinner' },
    ]);
    expect(new Set([...before, ...after].map((entry) => entry.id)).size).toBe(6);
    expect(await read(ana)).toEqual(before);
  });

  it('should double it in the same meal of the same day', async () => {
    const ana = await start();
    await log(ana, { amount: 1 });
    await log(ana, { amount: 2 });

    expect(await copy(ana, BREAKFAST, BREAKFAST)).toBe(204);

    expect(amounts(await read(ana))).toEqual([1, 2, 1, 2]);
  });
});

describe('copying a day', () => {
  it('should add its entries to the same meals of another day', async () => {
    const ana = await start();
    await log(ana, { day: TOMORROW, meal: 'lunch', amount: 9 });
    for (const [index, meal] of ['snacks', 'breakfast', 'dinner', 'lunch'].entries()) {
      await log(ana, { meal, amount: index + 1 });
    }

    expect(await copy(ana, DAY, NEXT_DAY)).toBe(204);

    expect((await read(ana, TOMORROW)).map(({ meal, amount }) => [meal, amount])).toEqual([
      ['lunch', 9],
      ['snacks', 1],
      ['breakfast', 2],
      ['dinner', 3],
      ['lunch', 4],
    ]);
  });
});

describe('copied entries', () => {
  it('should keep the nutrients of the original after the food changed or was deleted', async () => {
    const ana = await start();
    const [{ id: foodId }] = await db.insert(foods).values(SOUP).returning();
    const original = await log(ana, { foodId });

    await db.update(foods).set({ name: 'Other', calories: 500 }).where(eq(foods.id, foodId));
    await copy(ana, BREAKFAST, DINNER_TOMORROW);
    await db.delete(foods).where(eq(foods.id, foodId));
    await copy(ana, BREAKFAST, DINNER_TOMORROW);

    const { name, servings, nutrients } = original;
    const copied = { foodId: null, name, servings, nutrients };
    expect(await read(ana, TOMORROW)).toMatchObject([copied, copied]);
  });

  it('should come from any day, and go to one within a year of today', async () => {
    await log(await start());
    vi.setSystemTime(new Date('2028-06-01T12:00:00Z'));
    const ana = await start();

    expect(await copy(ana, DAY, { day: '2027-05-30', meal: null })).toBe(400);
    expect(await copy(ana, DAY, { day: '2029-06-03', meal: null })).toBe(400);
    expect(await copy(ana, DAY, { day: '2029-06-01', meal: null })).toBe(204);

    expect(await read(ana, '2029-06-01')).toHaveLength(1);
    expect(await db.$count(entries)).toBe(2);
  });

  it('should be as many as one copy allows, or none', async () => {
    const ana = await start();
    await fill(ana, MAX_COPIED_ENTRIES);

    expect(await copy(ana, DAY, NEXT_DAY)).toBe(204);
    const order = Array.from({ length: MAX_COPIED_ENTRIES }, (_, index) => index + 1);
    expect(amounts(await read(ana, TOMORROW))).toEqual(order);

    await log(ana);
    const id = randomUUID();
    expect(await copy(ana, DAY, NEXT_DAY, id)).toBe(422);
    expect(await read(ana, TOMORROW)).toHaveLength(MAX_COPIED_ENTRIES);
    // The ID was not used up.
    expect(await copy(ana, { day: TOMORROW, meal: null }, DAY, id)).toBe(204);
  });

  it('should be refused when there is nothing to copy', async () => {
    const ana = await start();
    await log(ana, { meal: 'lunch' });

    expect(await copy(ana, BREAKFAST, DINNER_TOMORROW)).toBe(404);
    expect(await copy(ana, NEXT_DAY, DAY)).toBe(404);

    expect(await db.$count(copies)).toBe(0);
  });

  it.each([
    [undefined, DINNER_TOMORROW],
    [BREAKFAST, null],
    [BREAKFAST, 'tomorrow'],
    [{ meal: 'breakfast' }, DINNER_TOMORROW],
    [{ day: TODAY }, NEXT_DAY],
    [BREAKFAST, { day: TOMORROW, meal: 'brunch' }],
    [BREAKFAST, { day: '2026-02-30', meal: 'lunch' }],
    [BREAKFAST, NEXT_DAY],
    [DAY, DINNER_TOMORROW],
  ])('should be refused from %j to %j', async (from, to) => {
    const ana = await start();
    await log(ana);

    expect(await copy(ana, from, to)).toBe(400);

    expect(await db.$count(entries)).toBe(1);
  });

  it('should be refused with an ID that is not a UUID, and without a body', async () => {
    const ana = await start();

    expect(await copy(ana, DAY, NEXT_DAY, 'first')).toBe(400);
    expect(await undo(ana, 'first')).toBe(400);
    expect((await send(ana, 'PUT', `/api/copies/${randomUUID()}`, null)).status).toBe(400);
  });
});

describe('repeating a copy', () => {
  it('should add nothing, also at once or after the original changed', async () => {
    const ana = await start();
    const { id: original } = await log(ana);
    const id = randomUUID();

    const statuses = await Promise.all([1, 2, 3].map(() => copy(ana, DAY, NEXT_DAY, id)));
    expect(statuses).toEqual([204, 204, 204]);
    const copied = await read(ana, TOMORROW);
    expect(copied).toHaveLength(1);

    await remove(ana, original);
    expect(await copy(ana, DAY, NEXT_DAY, id)).toBe(204);
    expect(await read(ana, TOMORROW)).toEqual(copied);
  });

  it('should replace it when it goes elsewhere', async () => {
    const ana = await start();
    await log(ana);
    const id = randomUUID();
    await copy(ana, BREAKFAST, DINNER_TOMORROW, id);

    expect(await copy(ana, BREAKFAST, { day: TODAY, meal: 'lunch' }, id)).toBe(204);

    expect(await read(ana, TOMORROW)).toEqual([]);
    expect((await read(ana)).map(({ meal }) => meal)).toEqual(['breakfast', 'lunch']);
  });

  it('should add nothing after undo', async () => {
    const ana = await start();
    await log(ana);
    const id = randomUUID();
    await copy(ana, DAY, NEXT_DAY, id);
    await undo(ana, id);

    expect(await copy(ana, DAY, NEXT_DAY, id)).toBe(409);

    expect(await read(ana, TOMORROW)).toEqual([]);
  });
});

describe('undoing a copy', () => {
  it('should remove only what it added, also when repeated', async () => {
    const ana = await start();
    await log(ana, { amount: 1 });
    await log(ana, { day: TOMORROW, amount: 2 });
    const id = randomUUID();
    await copy(ana, DAY, NEXT_DAY, id);
    await log(ana, { day: TOMORROW, amount: 3 });
    await copy(ana, DAY, NEXT_DAY);

    expect(await undo(ana, id)).toBe(204);
    expect(await undo(ana, id)).toBe(204);

    expect(amounts(await read(ana, TOMORROW))).toEqual([2, 3, 1]);
    expect(amounts(await read(ana))).toEqual([1]);
  });

  it('should remove copied entries that were changed or moved since', async () => {
    const ana = await start();
    await log(ana);
    const id = randomUUID();
    await copy(ana, DAY, NEXT_DAY, id);
    const [copied] = await read(ana, TOMORROW);
    const change = { userId: ana.userId, meal: 'snacks', amount: 5, serving: null };
    await send(ana, 'PATCH', `/api/entries/${copied.id}`, change);

    await undo(ana, id);

    expect(await read(ana, TOMORROW)).toEqual([]);
  });

  it('should keep the last removed entry, which can still be brought back', async () => {
    const ana = await start();
    const { id: original } = await log(ana);
    const id = randomUUID();
    await copy(ana, DAY, NEXT_DAY, id);
    await remove(ana, original);

    await undo(ana, id);

    expect(await restore(ana, original)).toBe(200);
    expect((await read(ana)).map((entry) => entry.id)).toEqual([original]);
  });

  it('should also remove a copied entry that was removed and brought back before', async () => {
    const ana = await start();
    await log(ana);
    const id = randomUUID();
    await copy(ana, DAY, NEXT_DAY, id);
    const [copied] = await read(ana, TOMORROW);
    await remove(ana, copied.id);
    await restore(ana, copied.id);

    await undo(ana, id);

    expect(await read(ana, TOMORROW)).toEqual([]);
  });

  it('should leave a copied entry that is brought back after it', async () => {
    const ana = await start();
    await log(ana);
    const id = randomUUID();
    await copy(ana, DAY, NEXT_DAY, id);
    const [copied] = await read(ana, TOMORROW);
    await remove(ana, copied.id);
    await undo(ana, id);

    expect(await restore(ana, copied.id)).toBe(200);
    await undo(ana, id);

    expect(await read(ana, TOMORROW)).toEqual([copied]);
  });
});

describe("another user's diary", () => {
  it('should not be copied from or to, and its copies should not be undone or replaced', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    await log(ana);
    const id = randomUUID();
    await copy(ana, DAY, NEXT_DAY, id);

    expect(await copy(boris, DAY, NEXT_DAY)).toBe(404);
    expect(await copy(boris, DAY, NEXT_DAY, randomUUID(), ana.userId)).toBe(409);
    await log(boris);
    expect(await copy(boris, BREAKFAST, DINNER_TOMORROW, id)).toBe(409);
    expect(await undo(boris, id)).toBe(204);
    expect(await undo(boris, id, ana.userId)).toBe(409);

    expect(await read(ana, TOMORROW)).toHaveLength(1);
    expect(await read(boris, TOMORROW)).toEqual([]);
    expect(await undo(ana, id)).toBe(204);
    expect(await read(ana, TOMORROW)).toEqual([]);
  });

  it('should stay when a user removes their account, and their own copies should go', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    for (const user of [ana, boris]) {
      await log(user);
      await copy(user, DAY, NEXT_DAY);
    }
    await remove(ana, (await read(ana, TOMORROW))[0].id);

    const path = `/api/account?userId=${ana.userId}`;
    expect((await ana.browser.request(path, { method: 'DELETE' })).status).toBe(204);

    expect(await db.$count(copies)).toBe(1);
    expect(await db.$count(removedEntries)).toBe(0);
    expect(await read(boris, TOMORROW)).toHaveLength(1);
  });

  it('should not be copied or undone without a session', async () => {
    const visitor = { browser: createBrowser(app), userId: randomUUID() };

    expect(await copy(visitor, DAY, NEXT_DAY)).toBe(401);
    expect(await undo(visitor, randomUUID())).toBe(401);
  });
});
