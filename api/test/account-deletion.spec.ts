import { type SQL, sql, TransactionRollbackError } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { type Database, openDatabase } from '../src/db/database';
import { requireEnv } from '../src/env';

const db = openDatabase(requireEnv('DATABASE_URL'));

// Only add a table here if none of its rows say anything about a user.
const WITHOUT_USER_DATA = ['messages', 'product_lookups'];

/**
 * Finds the tables whose rows can stay behind when their user is deleted.
 *
 * A table is covered when it references the user, or a covered table, with `onDelete: 'cascade'`.
 * The owner may be null, for rows that belong to nobody. Every reference to a user must cascade.
 * An ID without a reference could be a user's, so it is not covered.
 */
async function findUncovered(database: Pick<Database, 'execute'>): Promise<string[]> {
  const { rows } = await database.execute<{ name: string }>(sql`
    WITH RECURSIVE covered AS (
      SELECT 'users'::regclass::oid AS id
      UNION
      SELECT reference.conrelid
      FROM pg_constraint reference
      JOIN covered ON covered.id = reference.confrelid
      WHERE reference.contype = 'f' AND reference.confdeltype = 'c' AND (
        reference.confrelid = 'users'::regclass OR NOT EXISTS (
          SELECT FROM pg_attribute
          WHERE attrelid = reference.conrelid AND attnum = ANY (reference.conkey) AND NOT attnotnull
        )
      )
    )
    SELECT relname AS name
    FROM pg_class
    JOIN pg_namespace ON pg_namespace.oid = relnamespace
    WHERE relkind IN ('r', 'p')
      AND nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast', 'drizzle')
      AND (
        pg_class.oid NOT IN (SELECT id FROM covered)
        OR EXISTS (
          SELECT FROM pg_constraint
          WHERE conrelid = pg_class.oid AND contype = 'f'
            AND confrelid = 'users'::regclass AND confdeltype <> 'c'
        )
        OR EXISTS (
          SELECT FROM pg_attribute
          WHERE attrelid = pg_class.oid AND atttypid = 'uuid'::regtype AND NOT EXISTS (
            SELECT FROM pg_constraint
            WHERE conrelid = attrelid AND attnum = ANY (conkey)
              AND (contype = 'f' OR (contype = 'p' AND cardinality(conkey) = 1))
          )
        )
      )
    ORDER BY name
  `);
  return rows.map(({ name }) => name).filter((name) => !WITHOUT_USER_DATA.includes(name));
}

/** Finds the uncovered tables with more tables in the database, which are gone afterwards. */
async function findUncoveredWith(...tables: SQL[]): Promise<string[]> {
  let uncovered: string[] = [];
  await db
    .transaction(async (transaction) => {
      for (const table of tables) {
        await transaction.execute(table);
      }
      uncovered = await findUncovered(transaction);
      transaction.rollback();
    })
    .catch((error: unknown) => {
      if (!(error instanceof TransactionRollbackError)) {
        throw error;
      }
    });
  return uncovered;
}

afterAll(() => db.$client.end());

describe('deleting an account', () => {
  it('should cover every table with user data', async () => {
    expect(await findUncovered(db)).toEqual([]);
  });

  it('should not leave out a table that refers to a user', async () => {
    const { rows } = await db.execute(sql`
      SELECT conrelid::regclass::text AS name FROM pg_constraint
      WHERE contype = 'f' AND conrelid::regclass::text = ANY (${sql.param(WITHOUT_USER_DATA)})
    `);

    expect(rows).toEqual([]);
  });

  it.each([
    ['no reference', sql`user_id uuid NOT NULL`],
    ['a reference that blocks', sql`user_id uuid NOT NULL REFERENCES users`],
    ['a reference that is emptied', sql`user_id uuid REFERENCES users ON DELETE SET NULL`],
    [
      'a second reference that is emptied',
      sql`user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
          author_id uuid REFERENCES users ON DELETE SET NULL`,
    ],
    [
      'an optional reference to a covered table',
      sql`session text REFERENCES sessions ON DELETE CASCADE`,
    ],
    [
      'a covered parent, but a user without a reference',
      sql`session text NOT NULL REFERENCES sessions ON DELETE CASCADE, user_id uuid`,
    ],
  ])('should notice a new table with %s', async (_, columns) => {
    expect(await findUncoveredWith(sql`CREATE TABLE added (${columns})`)).toContain('added');
  });

  it('should accept new tables that are deleted with the user or with their parent', async () => {
    const uncovered = await findUncoveredWith(
      sql`CREATE TABLE parent (id int PRIMARY KEY, owner_id uuid REFERENCES users ON DELETE CASCADE)`,
      sql`CREATE TABLE child (parent_id int NOT NULL REFERENCES parent ON DELETE CASCADE)`,
    );

    expect(uncovered).not.toContain('parent');
    expect(uncovered).not.toContain('child');
  });
});
