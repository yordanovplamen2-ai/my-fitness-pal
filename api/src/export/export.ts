import type { ExportPart } from '@calorie-tracker/shared';
import { is, SQL, sql } from 'drizzle-orm';
import { PgColumn } from 'drizzle-orm/pg-core';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { copies, entries, foods, goals, savedMeals, sessions, users, weights } from '../db/schema';
import { type ExportedFields, type ExportedTable, USER_DATA } from './user-data';

const ABOUT = {
  units:
    'The end of a name is the unit: Kcal, G (grams), Kg, Cm, Percent or Years. "grams" of a serving is its weight. "per100G" is for 100 g, or for 100 ml with 1 ml as 1 g.',
  days: 'Days are dates in your time zone at that moment, which is not stored. Times are in UTC.',
  null: 'null is unknown, not set or not chosen.',
  names:
    'Our own foods have an English name and a Bulgarian one in "nameBg". Other foods have one name, in any language. "bg" of a serving has its Bulgarian name after 1 and after other numbers.',
  diary:
    'The nutrients of an entry are for the whole amount, as they were when you logged it. "myFoodId", "savedMeal.id" and "copyId" refer to "foods", "savedMeals" and "copies".',
  notIncluded:
    'Tokens that keep you signed in, technical values, and which foods of others or of ours an entry or a saved meal refers to.',
};

/** A list in the file. */
interface ExportedList {
  readonly data: ExportedTable;
  /** Never the same for two rows of a user. */
  readonly order: SQL;
  /** How many rows a part has, so that it fits into the 10 ms of a Worker. */
  readonly rows: number;
}

const LISTS: Readonly<Record<string, ExportedList>> = {
  goals: { data: USER_DATA.goals, order: sql`${goals.startsOn}`, rows: 500 },
  weights: { data: USER_DATA.weights, order: sql`${weights.day}`, rows: 500 },
  foods: { data: USER_DATA.foods, order: sql`${foods.name}, ${foods.id}`, rows: 100 },
  // Each can have 50 foods.
  savedMeals: {
    data: USER_DATA.savedMeals,
    order: sql`${savedMeals.name}, ${savedMeals.id}`,
    rows: 10,
  },
  diary: { data: USER_DATA.entries, order: sql`${entries.day}, ${entries.position}`, rows: 500 },
  copies: { data: USER_DATA.copies, order: sql`${copies.toDay}, ${copies.id}`, rows: 200 },
  signIns: {
    data: USER_DATA.sessions,
    order: sql`${sessions.expiresAt}, ${sessions.tokenHash}`,
    rows: 200,
  },
};

/**
 * Builds the endpoint that returns everything stored about the user. It needs a session and consent.
 *
 * @param db - The database.
 * @returns The endpoint, relative to `/api`.
 */
export function createExportRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/export', async (c) => {
    const part = c.req.query('part') ?? '0';
    if (!/^\d{1,6}$/.test(part)) {
      throw new HTTPException(400, { message: 'The part must be a number' });
    }
    requireSameUser(c, c.req.query('userId'));
    const json = await exportPart(db, c.var.user.id, Number(part));
    if (json === undefined) {
      throw new HTTPException(401, { message: 'The account does not exist anymore' });
    }
    return c.body(json, 200, { 'Content-Type': 'application/json' });
  });

  return app;
}

/**
 * Reads a part of everything stored about a user. The database writes the JSON, because Workers have
 * little time for it, and in one statement, so that no change can fall between two reads.
 *
 * @returns An {@link ExportPart} as JSON, or `undefined` without such a user.
 */
async function exportPart(db: Database, userId: string, part: number): Promise<string | undefined> {
  const lists = Object.entries(LISTS).map(([name, list]) => [name, readList(list, userId, part)]);
  const file = {
    format: sql`'calorie-tracker-export'`,
    formatVersion: sql`1`,
    exportedAt: writeTime(sql`now()`),
    about: sql`${JSON.stringify(ABOUT)}::json`,
    ...USER_DATA.users.fields,
    profile: readRow(USER_DATA.profiles, userId),
    lastRemovedEntry: readRow(USER_DATA.removedEntries, userId),
    ...(Object.fromEntries(lists) as Record<string, SQL>),
  };
  const { rows } = await db.execute<Omit<ExportPart, 'file'> & { file: string }>(sql`
    WITH my_foods AS (SELECT ${foods.id} FROM ${foods} WHERE ${foods.ownerId} = ${userId})
    SELECT stored.state, stored.has_more AS "hasMore", row_to_json(file)::text AS file
    FROM
      (SELECT ${listFields(file)} FROM ${users} WHERE ${users.id} = ${userId}) AS file,
      (${readState(userId, part)}) AS stored
  `);
  const [read] = rows;
  // Put together as text, because reading the file would take most of the time.
  return (
    read && `{"state":${JSON.stringify(read.state)},"hasMore":${read.hasMore},"file":${read.file}}`
  );
}

/**
 * Reads what changes with every change of the user's rows, and whether a list has more of them.
 *
 * `xmin` is the transaction that wrote a row.
 */
function readState(userId: string, part: number): SQL {
  const counts = Object.values(USER_DATA)
    .filter(({ owner }) => owner)
    .map((data) => {
      const list = Object.values(LISTS).find((other) => other.data === data);
      const shown = list ? sql`count(*) > ${(part + 1) * list.rows}::int` : sql`false`;
      return sql`
        SELECT count(*) AS stored, sum(hashtextextended(xmin::text, 0)) AS written,
          ${shown} AS has_more
        FROM ${data.table} WHERE ${data.owner} = ${userId}`;
    });
  return sql`
    SELECT string_agg(concat(stored, '.', written), ' ' ORDER BY place) AS state,
      bool_or(has_more) AS has_more
    FROM (${sql.join(
      counts.map(
        (count, place) =>
          sql`SELECT ${sql.raw(String(place))} AS place, one.* FROM (${count}) AS one`,
      ),
      sql` UNION ALL `,
    )}) AS tables`;
}

function readRow({ table, owner, fields }: ExportedTable, userId: string): SQL {
  return sql`(
    SELECT row_to_json(one)
    FROM (SELECT ${listFields(fields)} FROM ${table} WHERE ${owner} = ${userId}) AS one
  )`;
}

function readList({ data, order, rows }: ExportedList, userId: string, part: number): SQL {
  const { table, owner, fields } = data;
  // Finds the rows first, so that nothing is written for those of earlier parts.
  return sql`(
    SELECT coalesce(json_agg(one), '[]')
    FROM (
      SELECT ${listFields(fields)}
      FROM (
        SELECT * FROM ${table} WHERE ${owner} = ${userId}
        ORDER BY ${order} LIMIT ${rows} OFFSET ${part * rows}
      ) AS ${table}
      ORDER BY ${order}
    ) AS one
  )`;
}

function listFields(fields: ExportedFields): SQL {
  const selected = Object.entries(fields).map(
    ([name, field]) => sql`${writeField(field)} AS ${sql.identifier(name)}`,
  );
  return sql.join(selected, sql`, `);
}

function writeField(field: ExportedFields[string]): SQL {
  if (is(field, SQL)) {
    return field;
  }
  if (!is(field, PgColumn)) {
    return sql`(SELECT row_to_json(part) FROM (SELECT ${listFields(field as ExportedFields)}) AS part)`;
  }
  const type = field.getSQLType();
  if (type.startsWith('timestamp')) {
    return writeTime(sql`${field}`);
  }
  // Without the zeros that the database adds at the end.
  return type.startsWith('numeric') ? sql`trim_scale(${field})` : sql`${field}`;
}

function writeTime(time: SQL): SQL {
  return sql`to_char(${time} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
}
