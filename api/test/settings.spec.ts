import type { SessionResponse } from '@calorie-tracker/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const ANA = { sub: '1001', email: 'ana@example.com' };
const BORIS = { sub: '1002', email: 'boris@example.com' };

type Browser = ReturnType<typeof createBrowser>;

async function signIn(account = ANA): Promise<Browser> {
  const browser = createBrowser(app);
  await browser.signIn(fake, account);
  return browser;
}

async function start(account = ANA): Promise<Browser> {
  const browser = await signIn(account);
  const { userId } = await read(browser);
  await send(browser, 'POST', '/api/consent', { userId, storeHealthData: true, atLeast14: true });
  return browser;
}

function send(browser: Browser, method: string, path: string, body: unknown): Promise<Response> {
  return browser.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function read(browser: Browser): Promise<SessionResponse> {
  return (await (await browser.request('/api/session')).json()) as SessionResponse;
}

async function save(browser: Browser, changes: object): Promise<number> {
  const { userId } = await read(browser);
  return (await send(browser, 'PUT', '/api/settings', { userId, ...changes })).status;
}

beforeEach(async () => {
  await db.delete(users);
});

afterAll(() => db.$client.end());

describe('settings', () => {
  it('should preselect the meal until it is turned off', async () => {
    const browser = await start();
    expect(await read(browser)).toMatchObject({ preselectMeal: true });

    expect(await save(browser, { preselectMeal: false })).toBe(204);
    expect(await read(browser)).toMatchObject({ preselectMeal: false });

    expect(await save(browser, { preselectMeal: true })).toBe(204);
    expect(await read(browser)).toMatchObject({ preselectMeal: true });
  });

  it('should be the same on another device, also after signing in again', async () => {
    const [phone, laptop] = [await start(), await start()];

    await save(phone, { preselectMeal: false });

    expect(await read(laptop)).toMatchObject({ preselectMeal: false });
    expect(await read(await signIn())).toMatchObject({ preselectMeal: false });
  });

  it('should stay the same for other users, and go with the account', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];

    await save(ana, { preselectMeal: false });
    expect(await read(boris)).toMatchObject({ preselectMeal: true });

    await ana.request(`/api/account?userId=${(await read(ana)).userId}`, { method: 'DELETE' });
    expect(await read(await signIn(ANA))).toMatchObject({ preselectMeal: true });
  });

  it('should not be changed by naming another user, or from a tab that still shows them', async () => {
    const [ana, boris] = [await start(ANA), await start(BORIS)];
    const { userId } = await read(ana);

    expect(await save(boris, { userId, preselectMeal: false })).toBe(409);
    expect(await save(boris, { userId: undefined, preselectMeal: false })).toBe(409);

    expect(await read(ana)).toMatchObject({ preselectMeal: true });
    expect(await read(boris)).toMatchObject({ preselectMeal: true });
  });

  it('should have no language until one is chosen, and keep it on every device', async () => {
    const [phone, laptop, boris] = [await start(), await start(), await start(BORIS)];
    expect(await read(phone)).toMatchObject({ language: null });

    expect(await save(phone, { language: 'bg' })).toBe(204);

    expect(await read(laptop)).toMatchObject({ language: 'bg' });
    expect(await read(await signIn())).toMatchObject({ language: 'bg' });
    expect(await read(boris)).toMatchObject({ language: null });

    expect(await save(laptop, { language: 'en' })).toBe(204);
    expect(await read(phone)).toMatchObject({ language: 'en' });
  });

  it('should change only the settings in the request', async () => {
    const browser = await start();

    await save(browser, { language: 'bg' });
    await save(browser, { preselectMeal: false });
    expect(await read(browser)).toMatchObject({ language: 'bg', preselectMeal: false });

    await save(browser, { language: 'en' });
    expect(await read(browser)).toMatchObject({ language: 'en', preselectMeal: false });
  });

  it('should forget the language with the account', async () => {
    const browser = await start();
    await save(browser, { language: 'bg' });

    await browser.request(`/api/account?userId=${(await read(browser)).userId}`, {
      method: 'DELETE',
    });

    expect(await read(await signIn())).toMatchObject({ language: null });
  });

  it.each([
    {},
    { preselectMeal: null },
    { preselectMeal: 'false' },
    { preselectMeal: 0 },
    { preselectMeal: true, language: null },
    { language: 'de' },
    { language: 'BG' },
    { language: ['bg'] },
  ])('should be refused with %j', async (wrong) => {
    const browser = await start();

    expect(await save(browser, wrong)).toBe(400);

    expect(await read(browser)).toMatchObject({ preselectMeal: true, language: null });
  });

  it.each(['null', '[]', 'settings'])('should be refused with the body %s', async (body) => {
    const browser = await start();

    expect((await browser.request('/api/settings', { method: 'PUT', body })).status).toBe(400);
  });

  it('should not be changed without a session or consent', async () => {
    const visitor = createBrowser(app);

    expect((await send(visitor, 'PUT', '/api/settings', { preselectMeal: false })).status).toBe(
      401,
    );
    expect(await save(await signIn(), { preselectMeal: false })).toBe(403);
  });
});
