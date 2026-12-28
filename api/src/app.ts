import type { WelcomeResponse } from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { Database } from './db/database';
import { messages } from './db/schema';

/**
 * Builds the HTTP API.
 *
 * It does not listen on its own, so it can run on Node or on Workers (ADR-0003).
 *
 * @param db - The database every endpoint reads from and writes to.
 * @returns The Hono app.
 */
export function createApp(db: Database) {
  const app = new Hono();

  app.get('/api/welcome', async (c) => {
    const [message] = await db.select().from(messages).where(eq(messages.key, 'welcome'));
    if (!message) {
      throw new Error('The welcome message is missing from the database');
    }
    return c.json<WelcomeResponse>({ text: message.text });
  });

  return app;
}
