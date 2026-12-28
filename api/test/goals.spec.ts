import type { SessionResponse } from '@calorie-tracker/shared';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { goals, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const ANA = { sub: '1001', email: 'ana@example.com' };
const BORIS = { sub: '1002', email: 'boris@example.com' };
const FIRST = { calories: 2000, protein: 150, carbs: 200, fat: 66.7 };
const SECOND = { calories: 1800, protein: 112.5, carbs: 225, fat: 50 };
const THIRD = { calories: 2500, protein: 0, carbs: 0, fat: 277.8 };

type Browser = ReturnType<typeof createBrowser>;

function setTime(now: string): void {
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
}

async function readUserId(browser: Browser): Promise<string> {
  return ((await (await browser.request('/api/session')).json()) as SessionResponse).userId;
}

async function start(account = ANA): Promise<Browser> {
  const browser = createBrowser(app);
  await browser.signIn(fake, account);
  await send(browser, 'POST', '/api/consent', {
    userId: await readUserId(browser),
    storeHealthData: true,
    atLeast14: true,
  });
  return browser;
}

function send(browser: Browser, method: string, path: string, body: unknown): Promise<Response> {
  return browser.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function save(browser: Browser, day: string, values: object): Promise<number> {
  const body = { userId: await readUserId(browser), day, ...values };
  return (await send(browser, 'PUT', '/api/goals', body)).status;
}

async function read(browser: Browser, day: string): Promise<unknown> {
  const response = await browser.request(`/api/goals?day=${day}`);
  expect(response.status).toBe(200);
  return response.json();
}

beforeEach(async () => {
  await db.delete(users);
  setTime('2026-12-28T12:00:00Z');
});

afterEach(() => vi.useRealTimers());

afterAll(() => db.$client.end());

describe('goals', () => {
  it('should be missing until they are set, and then apply from that day', async () => {
    const browser = await start();
    expect(await read(browser, '2026-12-28')).toBeNull();

    expect(await save(browser, '2026-12-28', FIRST)).toBe(204);

    expect(await read(browser, '2026-12-27')).toBeNull();
    expect(await read(browser, '2026-12-28')).toEqual(FIRST);
    expect(await read(browser, '2027-06-01')).toEqual(FIRST);
  });

  it('should stay the same on days before a change', async () => {
    const browser = await start();
    await save(browser, '2026-12-28', FIRST);
    setTime('2026-12-31T12:00:00Z');
    await save(browser, '2026-12-31', SECOND);

    expect(await read(browser, '2026-12-28')).toEqual(FIRST);
    expect(await read(browser, '2026-12-30')).toEqual(FIRST);
    expect(await read(browser, '2026-12-31')).toEqual(SECOND);
    expect(await read(browser, '2027-01-01')).toEqual(SECOND);
  });

  it('should keep only the last of several changes on one day', async () => {
    const browser = await start();
    await save(browser, '2026-12-28', FIRST);
    await save(browser, '2026-12-28', SECOND);
    await save(browser, '2026-12-28', THIRD);

    expect(await read(browser, '2026-12-28')).toEqual(THIRD);
    expect(await db.$count(goals)).toBe(1);
  });

  it('should keep the last change after flying west, where it is an earlier day', async () => {
    const browser = await start();
    await save(browser, '2026-12-29', FIRST);
    await save(browser, '2026-12-28', SECOND);

    expect(await read(browser, '2026-12-28')).toEqual(SECOND);
    expect(await read(browser, '2026-12-29')).toEqual(SECOND);
  });

  it.each([
    // Just before and after midnight in Sofia.
    ['2026-12-28T21:59:59Z', '2026-12-28', 204],
    ['2026-12-28T22:00:00Z', '2026-12-29', 204],
    // The first and the last place on Earth to change the date.
    ['2026-12-28T09:59:59Z', '2026-12-29', 400],
    ['2026-12-28T10:00:00Z', '2026-12-29', 204],
    ['2026-12-28T11:59:59Z', '2026-12-27', 204],
    ['2026-12-28T12:00:00Z', '2026-12-27', 400],
    ['2026-12-28T12:00:00Z', '2027-12-28', 400],
  ])('should at %s answer a change from %s with %s', async (now, day, status) => {
    setTime(now);
    const browser = await start();

    expect(await save(browser, day, FIRST)).toBe(status);

    expect(await read(browser, day)).toEqual(status === 204 ? FIRST : null);
  });

  it.each([
    [{ calories: undefined }],
    [{ calories: 499 }],
    [{ calories: 10_001 }],
    [{ calories: 2000.5 }],
    [{ calories: '2000' }],
    [{ protein: undefined }],
    [{ protein: -1 }],
    [{ carbs: 2500.1 }],
    [{ carbs: null }],
    [{ fat: 66.67 }],
    [{ day: undefined }],
    [{ day: '2026-12-28T12:00:00Z' }],
  ])('should be refused with %j', async (wrong) => {
    const browser = await start();

    expect(await save(browser, '2026-12-28', { ...FIRST, ...wrong })).toBe(400);

    expect(await db.$count(goals)).toBe(0);
  });

  it.each(['null', '[]', 'goals'])('should be refused with the body %s', async (body) => {
    const browser = await start();

    expect((await browser.request('/api/goals', { method: 'PUT', body })).status).toBe(400);
  });

  it.each(['', '?day=', '?day=today', '?day=2026-02-30', '?day=0000-01-01'])(
    'should not be read with the query "%s"',
    async (query) => {
      expect((await (await start()).request(`/api/goals${query}`)).status).toBe(400);
    },
  );
});

describe("another user's goals", () => {
  it('should not be read, changed or removed', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    await save(ana, '2026-12-29', FIRST);

    expect(await read(boris, '2026-12-29')).toBeNull();
    // Boris's change removes later ones, but only his own.
    await save(boris, '2026-12-28', SECOND);

    expect(await read(ana, '2026-12-28')).toBeNull();
    expect(await read(ana, '2026-12-29')).toEqual(FIRST);
    expect(await read(boris, '2026-12-29')).toEqual(SECOND);
  });

  it('should not be changed by naming that user, or from a tab that still shows them', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    await save(ana, '2026-12-28', FIRST);

    expect(await save(boris, '2026-12-28', { ...SECOND, userId: await readUserId(ana) })).toBe(409);
    expect(await save(boris, '2026-12-28', { ...SECOND, userId: undefined })).toBe(409);

    expect(await read(ana, '2026-12-28')).toEqual(FIRST);
    expect(await read(boris, '2026-12-28')).toBeNull();
  });

  it('should stay when a user removes their account, and their own should go', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    await save(ana, '2026-12-28', FIRST);
    await save(boris, '2026-12-28', SECOND);

    await ana.request(`/api/account?userId=${await readUserId(ana)}`, { method: 'DELETE' });

    expect(await db.$count(goals)).toBe(1);
    expect(await read(boris, '2026-12-28')).toEqual(SECOND);
    expect(await read(await start(ANA), '2026-12-28')).toBeNull();
  });

  it('should not be read or changed without a session', async () => {
    const visitor = createBrowser(app);

    expect((await visitor.request('/api/goals?day=2026-12-28')).status).toBe(401);
    expect((await send(visitor, 'PUT', '/api/goals', FIRST)).status).toBe(401);
  });
});
