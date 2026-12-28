import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { messages } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';

const db = openDatabase(requireEnv('DATABASE_URL'));
const app = createApp(db, readSite({ SITE_OPEN: 'true' }));

describe('GET /api/welcome', () => {
  beforeEach(async () => {
    await db.delete(messages);
  });

  afterAll(() => db.$client.end());

  it('should return the welcome text stored in the database', async () => {
    await db.insert(messages).values({ key: 'welcome', text: 'Good morning' });

    const response = await app.request('/api/welcome');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: 'Good morning' });
  });
});
