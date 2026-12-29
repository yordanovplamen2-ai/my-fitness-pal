import type { SessionResponse } from '@calorie-tracker/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { sessions, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const ANA = { sub: '1001', email: 'ana@example.com' };
const BORIS = { sub: '1002', email: 'boris@example.com' };
const AGREED = { storeHealthData: true, atLeast14: true };

type Browser = ReturnType<typeof createBrowser>;

async function signIn(account = ANA): Promise<Browser> {
  const browser = createBrowser(app);
  await browser.signIn(fake, account);
  return browser;
}

async function consent(browser: Browser, body: object | null = AGREED): Promise<Response> {
  const userId = await readUserId(browser);
  return browser.request('/api/consent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body && { userId, ...body }),
  });
}

async function readSession(browser: Browser): Promise<unknown> {
  return (await browser.request('/api/session')).json();
}

async function readUserId(browser: Browser): Promise<string> {
  return ((await readSession(browser)) as SessionResponse).userId;
}

async function removeAccount(browser: Browser, userId?: string): Promise<Response> {
  return browser.request(`/api/account?userId=${userId ?? (await readUserId(browser))}`, {
    method: 'DELETE',
  });
}

beforeEach(async () => {
  await db.delete(users);
});

afterAll(() => db.$client.end());

describe('giving consent', () => {
  it('should be missing after the first sign-in', async () => {
    expect(await readSession(await signIn())).toMatchObject({ email: ANA.email, consented: false });
  });

  it('should store the time, only for the signed-in user', async () => {
    const [ana, boris] = [await signIn(ANA), await signIn(BORIS)];
    const before = Date.now();

    expect((await consent(ana)).status).toBe(204);

    const stored = new Map(
      (await db.select().from(users)).map((user) => [user.googleId, user.consentedAt]),
    );
    expect(stored.get(ANA.sub)?.getTime()).toBeGreaterThanOrEqual(before);
    expect(stored.get(ANA.sub)?.getTime()).toBeLessThanOrEqual(Date.now());
    expect(stored.get(BORIS.sub)).toBeNull();
    expect(await readSession(boris)).toMatchObject({ email: BORIS.email, consented: false });
  });

  it('should last for later sign-ins', async () => {
    await consent(await signIn());

    expect(await readSession(await signIn())).toMatchObject({ email: ANA.email, consented: true });
  });

  it('should keep the first time when repeated', async () => {
    const browser = await signIn();
    await consent(browser);
    const first = new Date('2026-01-01T00:00:00Z');
    await db.update(users).set({ consentedAt: first });

    expect((await consent(browser)).status).toBe(204);

    expect((await db.select().from(users))[0].consentedAt).toEqual(first);
  });

  it.each([
    [{}],
    [null],
    [{ storeHealthData: true }],
    [{ atLeast14: true }],
    [{ storeHealthData: false, atLeast14: true }],
    [{ storeHealthData: true, atLeast14: false }],
    [{ storeHealthData: 'true', atLeast14: 'true' }],
  ])('should be refused with %j', async (body) => {
    const browser = await signIn();

    const response = await consent(browser, body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: expect.any(String) as string });
    expect(await readSession(browser)).toMatchObject({ consented: false });
  });

  it('should be refused with a body that is not JSON', async () => {
    const browser = await signIn();

    const response = await browser.request('/api/consent', { method: 'POST', body: 'yes' });

    expect(response.status).toBe(400);
  });

  it('should be refused from a tab that still shows another user', async () => {
    const earlierId = await readUserId(await signIn(BORIS));
    const browser = await signIn();

    expect((await consent(browser, { ...AGREED, userId: earlierId })).status).toBe(409);
    expect((await consent(browser, { ...AGREED, userId: undefined })).status).toBe(409);

    expect(await readSession(browser)).toMatchObject({ consented: false });
  });

  it('should be refused without a session', async () => {
    expect((await consent(createBrowser(app))).status).toBe(401);
  });
});

describe('a user without consent', () => {
  // Only add an endpoint here if it neither stores nor returns health data.
  const OPEN = [
    'GET /api/site',
    'GET /api/health',
    'GET /api/welcome',
    'GET /api/auth/google',
    'GET /api/auth/google/callback',
    'DELETE /api/session',
    'GET /api/session',
    'POST /api/consent',
    'DELETE /api/account',
  ];

  it('should be refused by every other endpoint', async () => {
    const answering: string[] = [];
    // `ALL` marks middleware.
    for (const { method, path } of app.routes.filter((route) => route.method !== 'ALL')) {
      const response = await (await signIn()).request(path, { method });
      if (response.status !== 403) {
        answering.push(`${method} ${path}`);
      }
    }

    expect(answering).toEqual(OPEN);
  });

  it.each(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])(
    'should be refused at an address without an endpoint with %s, until they agree',
    async (method) => {
      const browser = await signIn();

      const refused = await browser.request('/api/unknown', { method });
      expect(refused.status).toBe(403);
      expect(await refused.json()).toEqual({ error: 'Give consent first' });

      await consent(browser);
      expect((await browser.request('/api/unknown', { method })).status).toBe(404);
    },
  );
});

describe('removing the account', () => {
  it('should remove the user and their sessions in every browser, and nobody else', async () => {
    const [phone, laptop, boris] = [await signIn(), await signIn(), await signIn(BORIS)];

    const response = await removeAccount(phone);

    expect(response.status).toBe(204);
    expect(phone.cookies.has('__Host-session')).toBe(false);
    expect((await laptop.request('/api/session')).status).toBe(401);
    expect((await boris.request('/api/session')).status).toBe(200);
    const left = await db.select().from(users);
    expect(left.map((user) => user.googleId)).toEqual([BORIS.sub]);
    expect((await db.select().from(sessions)).map((session) => session.userId)).toEqual([
      left[0].id,
    ]);
  });

  it('should be refused from a tab that still shows the consent step after the user agreed', async () => {
    const browser = await signIn();
    const path = `/api/account?userId=${await readUserId(browser)}&consented=false`;
    await consent(browser);

    expect((await browser.request(path, { method: 'DELETE' })).status).toBe(409);

    expect(await db.$count(users)).toBe(1);
  });

  it('should work without consent', async () => {
    const browser = await signIn();
    const path = `/api/account?userId=${await readUserId(browser)}&consented=false`;

    expect((await browser.request(path, { method: 'DELETE' })).status).toBe(204);

    expect(await db.$count(users)).toBe(0);
  });

  it('should lead to a new account without consent at the next sign-in', async () => {
    const browser = await signIn();
    const earlierId = await readUserId(browser);
    await consent(browser);
    await removeAccount(browser);

    const next = await signIn();
    expect(await readSession(next)).toMatchObject({ email: ANA.email, consented: false });
    expect(await readUserId(next)).not.toBe(earlierId);
  });

  it('should be refused from a tab that still shows another user', async () => {
    const earlierId = await readUserId(await signIn(BORIS));
    const browser = await signIn();

    expect((await removeAccount(browser, earlierId)).status).toBe(409);
    expect((await browser.request('/api/account', { method: 'DELETE' })).status).toBe(409);

    expect(await db.$count(users)).toBe(2);
  });

  it('should be refused without a session', async () => {
    const response = await createBrowser(app).request('/api/account', { method: 'DELETE' });

    expect(response.status).toBe(401);
  });
});
