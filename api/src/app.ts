import type { SiteResponse, WelcomeResponse } from '@calorie-tracker/shared';
import { eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { Database } from './db/database';
import { messages } from './db/schema';

/**
 * Builds the HTTP API.
 *
 * It does not listen on its own, so it can run on Node or on Workers (ADR-0003).
 *
 * @param db - The database every endpoint reads from and writes to.
 * @param site - The running site. When it is closed, only its description and its health can be read.
 * @returns The Hono app.
 */
export function createApp(db: Database, site: SiteResponse) {
  const app = new Hono();

  app.get('/api/site', (c) => c.json<SiteResponse>(site));

  app.get('/api/health', async (c) => {
    await db.execute(sql`SELECT 1`);
    return c.body(null, 204);
  });

  // Endpoints below this are refused while the site is closed, sign-up included.
  app.use('/api/*', (c, next) =>
    site.open ? next() : Promise.resolve(c.json({ error: 'The site is not open yet' }, 403)),
  );

  app.get('/api/welcome', async (c) => {
    const [message] = await db.select().from(messages).where(eq(messages.key, 'welcome'));
    if (!message) {
      throw new Error('The welcome message is missing from the database');
    }
    return c.json<WelcomeResponse>({ text: message.text });
  });

  return app;
}
