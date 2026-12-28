import {
  canBeToday,
  type GoalsResponse,
  isCalorieGoal,
  isDay,
  isMacroGoal,
  type SaveGoalsRequest,
} from '@calorie-tracker/shared';
import { and, desc, eq, gt, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser } from '../account/account';
import type { UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { goals } from '../db/schema';

/**
 * Builds the endpoints for the user's goals. They need a session and consent.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createGoalsRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/goals', async (c) => {
    const day = c.req.query('day');
    if (!isDay(day)) {
      throw new HTTPException(400, { message: 'The day must be a date as YYYY-MM-DD' });
    }
    const [found] = await db
      .select({
        calories: goals.calories,
        protein: goals.protein,
        carbs: goals.carbs,
        fat: goals.fat,
      })
      .from(goals)
      .where(and(eq(goals.userId, c.var.user.id), lte(goals.startsOn, day)))
      .orderBy(desc(goals.startsOn))
      .limit(1);
    return c.json<GoalsResponse>(found ?? null);
  });

  app.put('/goals', async (c) => {
    const body = await c.req.json<Partial<SaveGoalsRequest> | null>().catch(() => null);
    const { userId: shownUserId, day, calories, protein, carbs, fat } = body ?? {};
    if (!isDay(day) || !canBeToday(day, new Date())) {
      throw new HTTPException(400, { message: 'The day must be today' });
    }
    if (
      !isCalorieGoal(calories) ||
      !isMacroGoal(protein) ||
      !isMacroGoal(carbs) ||
      !isMacroGoal(fat)
    ) {
      throw new HTTPException(400, { message: 'Calories or macros are out of range' });
    }
    requireSameUser(c, shownUserId);
    const userId = c.var.user.id;
    const values = { calories, protein, carbs, fat };
    await db.transaction(async (transaction) => {
      await transaction
        .insert(goals)
        .values({ userId, startsOn: day, ...values })
        .onConflictDoUpdate({ target: [goals.userId, goals.startsOn], set: values });
      // After flying west, today can be before the last change, which must not replace this one tomorrow.
      await transaction.delete(goals).where(and(eq(goals.userId, userId), gt(goals.startsOn, day)));
    });
    return c.body(null, 204);
  });

  return app;
}
