import { prepareDatabase } from '../src/db/prepare-database';
import { requireEnv } from '../src/env';

/**
 * Prepares the test database.
 *
 * @throws Error when `DATABASE_URL` is not a test database, because the tests delete data.
 */
export default async function setup(): Promise<void> {
  const url = requireEnv('DATABASE_URL');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('DATABASE_URL must name a database that ends in _test');
  }
  await prepareDatabase(url);
}
