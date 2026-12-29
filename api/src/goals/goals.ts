import {
  type Goals,
  type GoalsResponse,
  type GoalWizardResponse,
  isGoals,
  isWizardAnswers,
  possibleTodays,
  type Profile,
  type SaveGoalsRequest,
  type Weight,
  yearsBetween,
} from '@calorie-tracker/shared';
import { and, desc, eq, gt, isNotNull, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database, Transaction } from '../db/database';
import { goals, profiles, users, weights } from '../db/schema';
import { readDay, readToday } from '../read-request';

/**
 * Builds the endpoints for the user's goals and the goal wizard. They need a session and consent.
 *
 * The answers in the wizard are only in bodies, because addresses can end up in logs.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createGoalsRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/goals', async (c) => {
    const day = readDay(c.req.query('day'));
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
    const day = readToday(body?.day);
    if (!isGoals(body)) {
      throw new HTTPException(400, { message: 'Calories or macros are out of range' });
    }
    const { userId: shownUserId, calories, protein, carbs, fat, answers } = body;
    if (answers !== undefined && !isWizardAnswers(answers)) {
      throw new HTTPException(400, {
        message: 'The answers are out of range, or do not fit together',
      });
    }
    requireSameUser(c, shownUserId);
    const userId = c.var.user.id;
    const calculationWeight = answers?.weight ?? null;
    const values = { calories, protein, carbs, fat, calculationWeight };
    await db.transaction(async (transaction) => {
      await lockGoals(transaction, userId);
      await storeGoals(transaction, userId, day, values);
      if (answers) {
        const { sex, age, height, activity, aim, pace } = answers;
        const profile = { answeredOn: day, sex, age, height, activity, aim, pace };
        await transaction
          .insert(profiles)
          .values({ userId, ...profile })
          .onConflictDoUpdate({ target: profiles.userId, set: profile });
      }
    });
    return c.body(null, 204);
  });

  app.get('/goal-wizard', async (c) => {
    const userId = c.var.user.id;
    const [found] = await db
      .select({
        answeredOn: profiles.answeredOn,
        profile: {
          sex: profiles.sex,
          age: profiles.age,
          height: profiles.height,
          activity: profiles.activity,
          aim: profiles.aim,
          pace: profiles.pace,
        },
      })
      .from(profiles)
      .where(eq(profiles.userId, userId));
    const [logged] = await db
      .select({ kilograms: weights.kilograms, day: weights.day })
      .from(weights)
      .where(eq(weights.userId, userId))
      .orderBy(desc(weights.day))
      .limit(1);
    // Goals that started after the answers came from an offer, whose weight is a trend.
    const isFromWizard = found && lte(goals.startsOn, found.answeredOn);
    const [calculated] = await db
      .select({ kilograms: goals.calculationWeight, day: goals.startsOn })
      .from(goals)
      .where(and(eq(goals.userId, userId), isNotNull(goals.calculationWeight), isFromWizard))
      .orderBy(desc(goals.startsOn))
      .limit(1);
    return c.json<GoalWizardResponse>({
      userId,
      profile: found ? withCurrentAge(found.profile, found.answeredOn) : null,
      weight: findLatest(logged, calculated),
    });
  });

  return app;
}

/**
 * Makes other changes of the user's goals wait until the transaction ends.
 *
 * @param transaction - The transaction.
 * @param userId - The user.
 */
export async function lockGoals(transaction: Transaction, userId: string): Promise<void> {
  // Not a full lock, which would also hold up what refers to the user, such as new entries.
  await transaction
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .for('no key update');
}

/**
 * Stores goals that apply from a day on, and ends the dismissal of an offer.
 *
 * @param transaction - The transaction, after {@link lockGoals}.
 * @param userId - The user.
 * @param day - The user's date.
 * @param values - The goals, with the weight that they were calculated with.
 */
export async function storeGoals(
  transaction: Transaction,
  userId: string,
  day: string,
  values: Goals & { readonly calculationWeight: number | null },
): Promise<void> {
  const stored = { ...values, dismissedOfferWeight: null };
  await transaction
    .insert(goals)
    .values({ userId, startsOn: day, ...stored })
    .onConflictDoUpdate({ target: [goals.userId, goals.startsOn], set: stored });
  // After flying west, today can be before the last change, which must not replace this one tomorrow.
  await transaction.delete(goals).where(and(eq(goals.userId, userId), gt(goals.startsOn, day)));
}

/** Adds the years since the answers, on the latest date that the user can have today. */
function withCurrentAge(profile: Profile, answeredOn: string): Profile {
  const years = yearsBetween(answeredOn, possibleTodays(new Date()).last);
  return { ...profile, age: profile.age + Math.max(0, years) };
}

/** Finds the weight of the latest day. On the same day, the logged one counts. */
function findLatest(
  logged: Weight | undefined,
  calculated: { readonly kilograms: number | null; readonly day: string } | undefined,
): Weight | null {
  if (!calculated || calculated.kilograms === null || (logged && logged.day >= calculated.day)) {
    return logged ?? null;
  }
  return { kilograms: calculated.kilograms, day: calculated.day };
}
