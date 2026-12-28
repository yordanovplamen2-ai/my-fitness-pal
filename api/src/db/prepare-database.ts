import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { loadGenericFoods } from '../foods/load-generic-foods';
import { openDatabase } from './database';

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../migrations', import.meta.url));

/**
 * Creates the database if it is missing, applies the pending migrations and loads the generic foods.
 *
 * @param url - The connection string. Its user must be allowed to create databases.
 */
export async function prepareDatabase(url: string): Promise<void> {
  await createIfMissing(url);
  const db = openDatabase(url);
  try {
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    await loadGenericFoods(db);
  } finally {
    await db.$client.end();
  }
}

/**
 * Creates the database named in the connection string, unless it exists.
 *
 * @param url - The connection string.
 */
async function createIfMissing(url: string): Promise<void> {
  const adminUrl = new URL(url);
  const name = adminUrl.pathname.slice(1);
  adminUrl.pathname = '/postgres';
  const client = new pg.Client(adminUrl.href);
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount === 0) {
      await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
    }
  } finally {
    await client.end();
  }
}
