import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../src/db/database';
import { requireEnv } from '../src/env';

const db = openDatabase(requireEnv('DATABASE_URL'));
const admin = openDatabase(requireEnv('DATABASE_URL'));

describe('openDatabase', () => {
  afterAll(() => Promise.all([db.$client.end(), admin.$client.end()]));

  it('should reconnect after PostgreSQL closes an idle connection', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rows } = await db.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`);

    await admin.execute(sql`SELECT pg_terminate_backend(${rows[0].pid})`);
    await vi.waitFor(() => expect(db.$client.totalCount).toBe(0));

    expect((await db.execute(sql`SELECT 1`)).rowCount).toBe(1);
    expect(log).toHaveBeenCalledOnce();
  });
});
