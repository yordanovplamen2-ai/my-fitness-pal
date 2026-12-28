import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';

const db = openDatabase(requireEnv('DATABASE_URL'));
const release = { VERSION: 'v1.2.3', COMMIT: 'abc123', DEPLOYED_AT: '2026-12-28T10:00:00Z' };

afterAll(() => db.$client.end());

describe('GET /api/site', () => {
  it('should return the running version, commit and date', async () => {
    const app = createApp(db, readSite({ ...release, SITE_OPEN: 'true' }));

    const response = await app.request('/api/site');

    expect(await response.json()).toEqual({
      open: true,
      version: 'v1.2.3',
      commit: 'abc123',
      deployedAt: '2026-12-28T10:00:00Z',
    });
  });
});

describe('a closed site', () => {
  it.each([undefined, '', 'false', 'TRUE'])('should be closed when SITE_OPEN is %j', (value) => {
    expect(readSite({ SITE_OPEN: value }).open).toBe(false);
  });

  it('should answer only its description and its health', async () => {
    const app = createApp(db, readSite(release));

    expect((await app.request('/api/site')).status).toBe(200);
    expect((await app.request('/api/health')).status).toBe(204);
    expect((await app.request('/api/welcome')).status).toBe(403);
    expect((await app.request('/api/anything', { method: 'POST' })).status).toBe(403);
  });
});
