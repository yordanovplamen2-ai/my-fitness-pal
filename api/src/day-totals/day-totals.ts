import {
  type DayTotals,
  type DayTotalsResponse,
  daysBetween,
  MAX_TOTAL_DAYS,
} from '@calorie-tracker/shared';
import { and, between, desc, eq, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { entries, goals } from '../db/schema';
import { readDay } from '../read-request';

/**
 * Builds the endpoint for what the user ate on each day. It needs a session and consent.
 *
 * @param db - The database.
 * @returns The endpoint, relative to `/api`.
 */
export function createDayTotalsRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/day-totals', async (c) => {
    const from = readDay(c.req.query('from'));
    const to = readDay(c.req.query('to'));
    const days = daysBetween(from, to) + 1;
    if (days < 1 || days > MAX_TOTAL_DAYS) {
      throw new HTTPException(400, { message: `There must be 1 to ${MAX_TOTAL_DAYS} days` });
    }
    return c.json<DayTotalsResponse>({ days: await readDayTotals(db, c.var.user.id, from, to) });
  });

  return app;
}

/** Reads all days with one query. They are totalled like `totalNutrients` does it for Today. */
async function readDayTotals(
  db: Database,
  userId: string,
  from: string,
  to: string,
): Promise<DayTotals[]> {
  const eaten = db
    .select({
      day: entries.day,
      amounts: sql`json_build_object(
        'calories', sum(round(${entries.calories})),
        'protein', sum(round(${entries.protein}, 1)),
        'carbs', sum(round(${entries.carbs}, 1)),
        'fat', sum(round(${entries.fat}, 1))
      )`.as('amounts'),
    })
    .from(entries)
    .where(and(eq(entries.userId, userId), between(entries.day, from, to)))
    .groupBy(entries.day);
  const applied = db
    .select({
      amounts: sql`json_build_object(
        'calories', ${goals.calories},
        'protein', ${goals.protein},
        'carbs', ${goals.carbs},
        'fat', ${goals.fat}
      )`.as('amounts'),
    })
    .from(goals)
    .where(and(eq(goals.userId, userId), lte(goals.startsOn, sql`days.day`)))
    .orderBy(desc(goals.startsOn))
    .limit(1);
  const { rows } = await db.execute<{ [Key in keyof DayTotals]: DayTotals[Key] }>(sql`
    SELECT days.day::text AS day, eaten.amounts AS eaten, applied.amounts AS goals
    FROM (
      SELECT ${from}::date + index AS day
      FROM generate_series(0, ${to}::date - ${from}::date) AS index
    ) AS days
    LEFT JOIN ${eaten} AS eaten ON eaten.day = days.day
    LEFT JOIN LATERAL ${applied} AS applied ON true
    ORDER BY days.day
  `);
  return rows;
}
