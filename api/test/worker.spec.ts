import type { ExecutionContext } from 'hono';
import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../src/db/database';
import { messages } from '../src/db/schema';
import { requireEnv } from '../src/env';
import worker from '../src/worker';

const url = new URL(requireEnv('DATABASE_URL'));
const db = openDatabase(url.href);
url.searchParams.set('application_name', 'worker-test');

async function countWorkerConnections(): Promise<number> {
  const { rows } = await db.execute<{ count: number }>(
    sql`SELECT count(*)::int AS count FROM pg_stat_activity WHERE application_name = 'worker-test'`,
  );
  return rows[0].count;
}

describe('worker', () => {
  beforeEach(async () => {
    await db.delete(messages);
    await db.insert(messages).values({ key: 'welcome', text: 'Good morning' });
  });

  afterAll(() => db.$client.end());

  it('should answer several requests and close their connections', async () => {
    const waitUntil = vi.fn<(promise: Promise<unknown>) => void>();
    const context = { waitUntil } as unknown as ExecutionContext;

    for (let count = 1; count <= 2; count++) {
      const request = new Request('http://localhost/api/welcome');
      const response = await worker.fetch(
        request,
        { DATABASE_URL: url.href, SITE_OPEN: 'true' },
        context,
      );

      expect(await response.json()).toEqual({ text: 'Good morning' });
      expect(waitUntil).toHaveBeenCalledTimes(count);
      await waitUntil.mock.lastCall?.[0];
    }

    await vi.waitFor(async () => expect(await countWorkerConnections()).toBe(0));
  });
});
