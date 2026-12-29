import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

/**
 * Opens a connection pool to a PostgreSQL database.
 *
 * @param url - The connection string.
 * @returns The database, with its pool as `$client`.
 */
export function openDatabase(url: string) {
  const db = drizzle({
    connection: { connectionString: url, connectionTimeoutMillis: 10_000 },
    schema,
  });
  // Without a listener, losing an idle connection ends the process. The pool replaces it.
  db.$client.on('error', (error) => {
    // On Workers, closing the pool also reports its closed connections here.
    if (!db.$client.ending) {
      console.error('Lost an idle database connection:', error.message);
    }
  });
  return db;
}

export type Database = ReturnType<typeof openDatabase>;

export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
