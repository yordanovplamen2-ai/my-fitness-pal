import type {
  ErrorResponse,
  SessionResponse,
  SiteResponse,
  WelcomeResponse,
} from '@calorie-tracker/shared';
import { eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { createAccountRoutes, requireConsent } from './account/account';
import { createAuthRoutes, requireSameOrigin, requireUser, type UserEnv } from './auth/auth';
import type { Google } from './auth/google';
import { createDayTotalsRoutes } from './day-totals/day-totals';
import type { Database } from './db/database';
import { messages } from './db/schema';
import { createCopiesRoutes } from './entries/copies';
import { createEntriesRoutes } from './entries/entries';
import { logError } from './errors';
import { createExportRoutes } from './export/export';
import { createDescribeRoutes } from './foods/describe';
import { createFoodsRoutes } from './foods/foods';
import { createMyFoodsRoutes } from './foods/my-foods';
import type { OpenFoodFacts } from './foods/open-food-facts';
import { type Usda, UsdaError } from './foods/usda';
import { createGoalOfferRoutes } from './goals/goal-offer';
import { createGoalsRoutes } from './goals/goals';
import { createSavedMealsRoutes } from './saved-meals/saved-meals';
import { createSettingsRoutes } from './settings/settings';
import { createWeightsRoutes } from './weights/weights';

/**
 * Builds the HTTP API.
 *
 * It does not listen on its own, so it can run on Node or on Workers (ADR-0003).
 *
 * @param db - The database every endpoint reads from and writes to.
 * @param site - The running site. When it is closed, only its description and its health can be read.
 * @param google - Google, or `undefined` without credentials. Nobody can sign in then.
 * @param usda - USDA's food database, or `undefined` without a key. Only our own foods are found then.
 * @param openFoodFacts - Open Food Facts, or `undefined` when unknown barcodes can't be looked up.
 * @returns The Hono app.
 */
export function createApp(
  db: Database,
  site: SiteResponse,
  google?: Google,
  usda?: Usda,
  openFoodFacts?: OpenFoodFacts,
) {
  const app = new Hono<UserEnv>();

  app.notFound((c) => c.json<ErrorResponse>({ error: 'Not found' }, 404));

  app.onError((error, c) => {
    if (error instanceof HTTPException) {
      return c.json<ErrorResponse>({ error: error.message }, error.status);
    }
    if (error instanceof UsdaError) {
      logError('USDA failed', error);
      return c.json<ErrorResponse>({ error: 'USDA did not answer' }, error.status);
    }
    logError('Request failed', error);
    return c.json<ErrorResponse>({ error: 'Something went wrong' }, 500);
  });

  app.use(async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.use(requireSameOrigin);

  app.get('/api/site', (c) => c.json<SiteResponse>(site));

  app.get('/api/health', async (c) => {
    await db.execute(sql`SELECT 1`);
    return c.body(null, 204);
  });

  // Endpoints below this are refused while the site is closed, sign-up included.
  app.use('/api/*', (_, next) => {
    if (!site.open) {
      throw new HTTPException(403, { message: 'The site is not open yet' });
    }
    return next();
  });

  app.get('/api/welcome', async (c) => {
    const [message] = await db.select().from(messages).where(eq(messages.key, 'welcome'));
    if (!message) {
      throw new Error('The welcome message is missing from the database');
    }
    return c.json<WelcomeResponse>({ text: message.text });
  });

  app.route('/api', createAuthRoutes(db, google));

  // Endpoints below this need a session.
  app.use('/api/*', requireUser(db));

  app.get('/api/session', (c) =>
    c.json<SessionResponse>({
      userId: c.var.user.id,
      email: c.var.user.email,
      consented: c.var.user.consentedAt !== null,
      preselectMeal: c.var.user.preselectMeal,
      language: c.var.user.language,
    }),
  );

  app.route('/api', createAccountRoutes(db));

  // Endpoints below this need consent. All that store or return health data belong here.
  app.use('/api/*', requireConsent);

  app.route('/api', createSettingsRoutes(db));
  app.route('/api', createExportRoutes(db));
  app.route('/api', createGoalsRoutes(db));
  app.route('/api', createGoalOfferRoutes(db));
  app.route('/api', createFoodsRoutes(db, usda, openFoodFacts));
  app.route('/api', createDescribeRoutes(db));
  app.route('/api', createMyFoodsRoutes(db));
  app.route('/api', createSavedMealsRoutes(db));
  app.route('/api', createEntriesRoutes(db, usda));
  app.route('/api', createCopiesRoutes(db));
  app.route('/api', createDayTotalsRoutes(db));
  app.route('/api', createWeightsRoutes(db));

  return app;
}
