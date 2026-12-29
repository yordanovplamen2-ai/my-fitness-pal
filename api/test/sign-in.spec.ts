import { eq, sql } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from 'vitest';
import { createFakeGoogle, type FakeGoogleFaults } from '../dev/fake-google';
import { createApp } from '../src/app';
import { readGoogle } from '../src/auth/google';
import { openDatabase } from '../src/db/database';
import { sessions, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';

const db = openDatabase(requireEnv('DATABASE_URL'));
const site = readSite({ SITE_OPEN: 'true' });
const fake = createFakeGoogle();
const app = createApp(db, site, fake.google);
const SESSION = '__Host-session';
const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(async () => {
  await db.delete(users);
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => db.$client.end());

describe('signing in', () => {
  it('should create an account and open the app', async () => {
    const browser = createBrowser(app);

    const response = await browser.signIn(fake);

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/');
    const session = await browser.request('/api/session');
    expect(session.status).toBe(200);
    expect(await session.json()).toEqual({
      userId: expect.any(String) as string,
      email: 'ana@example.com',
      consented: false,
      language: null,
      preselectMeal: true,
    });
  });

  it('should open the same account again, also when its email has changed', async () => {
    await createBrowser(app).signIn(fake, { sub: '1001', email: 'ana@example.com' });
    const [before] = await db.select().from(users);

    const browser = createBrowser(app);
    await browser.signIn(fake, { sub: '1001', email: 'new@example.com' });

    expect(await db.select().from(users)).toEqual([{ ...before, email: 'new@example.com' }]);
    expect(await (await browser.request('/api/session')).json()).toMatchObject({
      email: 'new@example.com',
    });
  });

  it('should keep two Google accounts with the same email apart', async () => {
    await createBrowser(app).signIn(fake, { sub: '1001', email: 'ana@example.com' });
    await createBrowser(app).signIn(fake, { sub: '1002', email: 'ana@example.com' });

    expect(await db.$count(users)).toBe(2);
  });

  it('should store only the Google account ID, the email and the settings', async () => {
    const named = createFakeGoogle({
      claims: { name: 'Ana Ivanova', picture: 'https://example.com/ana.png' },
    });
    await createBrowser(createApp(db, site, named.google)).signIn(named);

    const { rows } = await db.execute(sql`SELECT * FROM users`);

    expect(rows).toEqual([
      {
        id: expect.any(String) as string,
        google_id: '1001',
        email: 'ana@example.com',
        consented_at: null,
        language: null,
        preselect_meal: true,
        target_weight: null,
        usda_lookups: 0,
        usda_lookups_since: null,
        product_lookups: 0,
        product_lookups_since: null,
      },
    ]);
  });

  it('should ask Google only for the account ID and email, with state, nonce and PKCE', async () => {
    const google = readGoogle({ GOOGLE_CLIENT_ID: 'my-id', GOOGLE_CLIENT_SECRET: 'my-secret' });
    const response = await createBrowser(createApp(db, site, google)).request('/api/auth/google');

    const url = new URL(response.headers.get('Location') ?? '');
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    const { state, nonce, code_challenge, ...rest } = Object.fromEntries(url.searchParams);
    expect(rest).toEqual({
      client_id: 'my-id',
      redirect_uri: 'https://calories.test/api/auth/google/callback',
      response_type: 'code',
      scope: 'openid email',
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    const secrets = [state, nonce, code_challenge];
    expect(new Set(secrets).size).toBe(3);
    secrets.forEach((secret) => expect(secret).toMatch(/^[\w-]{43}$/));
  });

  it.each([{}, { GOOGLE_CLIENT_ID: 'my-id' }, { GOOGLE_CLIENT_SECRET: 'my-secret' }])(
    'should be unavailable with only the credentials %j',
    async (env) => {
      const browser = createBrowser(createApp(db, site, readGoogle(env)));

      for (const path of ['/api/auth/google', '/api/auth/google/callback?code=1&state=1']) {
        const response = await browser.request(path);
        expect(response.headers.get('Location')).toBe('/?signInProblem=unavailable');
      }
    },
  );
});

describe('a sign-in that does not finish', () => {
  let log: MockInstance<typeof console.error>;

  beforeEach(() => {
    log = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  async function expectRefused(response: Response, code: string) {
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/?signInProblem=failed');
    expect(response.headers.get('Set-Cookie') ?? '').not.toContain(SESSION);
    expect(await db.$count(users)).toBe(0);
    expect(JSON.stringify(log.mock.calls)).toContain(code);
  }

  it('should say that it was cancelled', async () => {
    const browser = createBrowser(app);
    const state = (await browser.startSignIn()).get('state');

    const response = await browser.request(
      `/api/auth/google/callback?error=access_denied&state=${state}`,
    );

    expect(response.headers.get('Location')).toBe('/?signInProblem=cancelled');
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    ['server_error', 'server_error'],
    ['ana@example.com', 'code_missing'],
  ])('should fail when Google sends the error %s', async (error, code) => {
    const browser = createBrowser(app);
    const state = (await browser.startSignIn()).get('state');

    const response = await browser.request(
      `/api/auth/google/callback?error=${error}&state=${state}`,
    );

    await expectRefused(response, code);
    expect(JSON.stringify(log.mock.calls)).not.toContain('ana@');
  });

  it('should refuse another state', async () => {
    const browser = createBrowser(app);
    const query = await browser.startSignIn();
    query.set('state', 'other');

    const response = await browser.request(
      fake.approve(query, { sub: '1001', email: 'ana@example.com' }),
    );

    await expectRefused(response, 'state_mismatch');
  });

  it('should refuse a sign-in that another browser started', async () => {
    const query = await createBrowser(app).startSignIn();
    const url = fake.approve(query, { sub: '1001', email: 'ana@example.com' });

    await expectRefused(await createBrowser(app).request(url), 'state_mismatch');
  });

  it('should refuse the same answer from Google twice', async () => {
    const browser = createBrowser(app);
    const url = fake.approve(await browser.startSignIn(), {
      sub: '1001',
      email: 'ana@example.com',
    });
    await browser.request(url);
    await db.delete(users);

    await expectRefused(await browser.request(url), 'state_mismatch');
  });

  it('should refuse a code that was issued for another sign-in', async () => {
    const browser = createBrowser(app);
    const query = await browser.startSignIn();
    query.set('code_challenge', 'other');

    const response = await browser.request(
      fake.approve(query, { sub: '1001', email: 'ana@example.com' }),
    );

    await expectRefused(response, 'invalid_grant');
  });

  const hourAgo = Math.floor(Date.now() / 1000) - 3600;

  it.each<[string, string, FakeGoogleFaults]>([
    ['signed with an unknown key', 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED', { wrongKey: true }],
    [
      'from another issuer',
      'ERR_JWT_CLAIM_VALIDATION_FAILED',
      { claims: { iss: 'https://example.com' } },
    ],
    ['for another app', 'ERR_JWT_CLAIM_VALIDATION_FAILED', { claims: { aud: 'other-client-id' } }],
    ['that has expired', 'ERR_JWT_EXPIRED', { claims: { exp: hourAgo } }],
    ['without an expiry', 'ERR_JWT_CLAIM_VALIDATION_FAILED', { claims: { exp: undefined } }],
    ['with another nonce', 'nonce_mismatch', { claims: { nonce: 'other' } }],
    ['without a nonce', 'nonce_mismatch', { claims: { nonce: undefined } }],
    ['without an account ID', 'account_missing', { claims: { sub: undefined } }],
    ['without an email', 'account_missing', { claims: { email: undefined } }],
  ])('should refuse an ID token %s', async (_, code, faults) => {
    const faulty = createFakeGoogle(faults);

    const response = await createBrowser(createApp(db, site, faulty.google)).signIn(faulty);

    await expectRefused(response, code);
  });

  it.each<[string, string, () => Response]>([
    [
      'refuses the credentials',
      'invalid_client',
      () => Response.json({ error: 'invalid_client' }, { status: 401 }),
    ],
    ['is down', 'google_503', () => new Response('Unavailable', { status: 503 })],
    ['sends no ID token', 'id_token_missing', () => Response.json({})],
    [
      'does not answer',
      'TypeError',
      () => {
        throw new TypeError('fetch failed');
      },
    ],
  ])('should fail when Google %s', async (_, code, tokenResponse) => {
    const faulty = createFakeGoogle({ tokenResponse });

    const response = await createBrowser(createApp(db, site, faulty.google)).signIn(faulty);

    await expectRefused(response, code);
  });

  it('should not log the account when the database fails', async () => {
    await createBrowser(app).signIn(fake, { sub: '\0secret-id', email: 'secret@example.com' });

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('insert into');
    expect(logged).not.toContain('secret');
  });
});

describe('a session', () => {
  it('should lead to a JSON error at an unknown address', async () => {
    const browser = createBrowser(app);
    await browser.signIn(fake);
    await db.update(users).set({ consentedAt: new Date() });

    const response = await browser.request('/api/unknown');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found' });
  });

  it('should stay for 90 days in a cookie that scripts and other sites cannot use', async () => {
    const response = await createBrowser(app).signIn(fake);

    const cookie = response.headers.getSetCookie().find((line) => line.startsWith(SESSION));
    expect(cookie?.split('; ').slice(1).sort()).toEqual(
      ['HttpOnly', 'Max-Age=7776000', 'Path=/', 'SameSite=Lax', 'Secure'].sort(),
    );
  });

  it('should be stored only as a hash', async () => {
    const browser = createBrowser(app);
    await browser.signIn(fake);

    const [stored] = await db.select().from(sessions);

    expect(browser.cookies.get(SESSION)).toMatch(/^[\w-]{43}$/);
    expect(JSON.stringify(stored)).not.toContain(browser.cookies.get(SESSION));
    browser.cookies.set(SESSION, stored.tokenHash);
    expect((await browser.request('/api/session')).status).toBe(401);
  });

  it('should end after 90 days', async () => {
    const browser = createBrowser(app);
    await browser.signIn(fake);
    const [{ expiresAt }] = await db.select().from(sessions);
    expect(Math.round((expiresAt.getTime() - Date.now()) / DAY_MS)).toBe(90);

    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });

    expect((await browser.request('/api/session')).status).toBe(401);
  });

  it('should remove expired sessions at the next sign-in', async () => {
    await createBrowser(app).signIn(fake);
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });

    await createBrowser(app).signIn(fake);

    expect(await db.$count(sessions)).toBe(1);
  });

  it('should end on the server when signing out, and only there', async () => {
    const [phone, laptop] = [createBrowser(app), createBrowser(app)];
    await phone.signIn(fake);
    await laptop.signIn(fake);
    const token = phone.cookies.get(SESSION) ?? '';

    expect((await phone.request('/api/session', { method: 'DELETE' })).status).toBe(204);

    expect(phone.cookies.has(SESSION)).toBe(false);
    phone.cookies.set(SESSION, token);
    expect((await phone.request('/api/session')).status).toBe(401);
    expect((await laptop.request('/api/session')).status).toBe(200);
  });

  it('should end when the same browser signs in again', async () => {
    const browser = createBrowser(app);
    await browser.signIn(fake);
    await browser.signIn(fake, { sub: '1002', email: 'boris@example.com' });

    expect(await db.$count(sessions)).toBe(1);
  });

  it('should end with the account', async () => {
    const browser = createBrowser(app);
    await browser.signIn(fake);

    await db.delete(users).where(eq(users.googleId, '1001'));

    expect((await browser.request('/api/session')).status).toBe(401);
    expect(await db.$count(sessions)).toBe(0);
  });

  it.each([undefined, 'https://evil.test', 'https://other.calories.test', 'null'])(
    'should not be ended by a request from the origin %s',
    async (origin) => {
      const browser = createBrowser(app);
      await browser.signIn(fake);
      const headers = new Headers({ Cookie: `${SESSION}=${browser.cookies.get(SESSION)}` });
      if (origin) {
        headers.set('Origin', origin);
      }

      const response = await app.request('https://calories.test/api/session', {
        method: 'DELETE',
        headers,
      });

      expect(response.status).toBe(403);
      expect((await browser.request('/api/session')).status).toBe(200);
    },
  );
});
