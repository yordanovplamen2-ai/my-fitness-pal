import { sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';

const db = openDatabase(requireEnv('DATABASE_URL'));

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => db.$client.end());

describe('API errors', () => {
  const app = createApp(db, readSite({ SITE_OPEN: 'true' }));
  const closed = createApp(db, readSite({}));

  // Below `/api`, everything needs a session, so these are outside it.
  app.get('/test/query', async (c) => {
    await db.execute(sql`SELECT ${'secret@example.com'}::int`);
    return c.body(null);
  });
  app.get('/test/error', () => {
    throw new Error('secret@example.com\n    at secret@example.com');
  });
  app.get('/test/refused', () => {
    throw new HTTPException(400, { message: 'Bad request' });
  });

  it.each([
    ['without a session', 401, () => app.request('/api/session')],
    ['at an unknown address without a session', 401, () => app.request('/api/unknown')],
    ['outside the API', 404, () => app.request('/unknown')],
    ['on a closed site', 403, () => closed.request('/api/session')],
    ['from another site', 403, () => app.request('/api/session', { method: 'POST' })],
    ['on a refused request', 400, () => app.request('/test/refused')],
  ])('should be JSON %s', async (_, status, send) => {
    const response = await send();

    expect(response.status).toBe(status);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: expect.any(String) as string });
  });

  it('should log a failed query without its values', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await app.request('/test/query');

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Something went wrong' });
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('SELECT $1::int');
    expect(logged).toContain('22P02');
    expect(logged).toContain('errors.spec.ts');
    expect(logged).not.toContain('secret');
  });

  it('should log other errors without their message', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect((await app.request('/test/error')).status).toBe(500);

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('errors.spec.ts');
    expect(logged).not.toContain('secret');
  });
});
