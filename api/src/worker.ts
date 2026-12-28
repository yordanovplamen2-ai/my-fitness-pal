import type { ExecutionContext } from 'hono';
import { createApp } from './app';
import { openDatabase } from './db/database';
import { readSite, type SiteEnv } from './site';

interface Env extends SiteEnv {
  readonly DATABASE_URL: string;
}

/**
 * Runs the API on Cloudflare Workers.
 */
export default {
  /**
   * Answers one request with its own database connection, because Workers can't share one between requests.
   *
   * @param request - The request.
   * @param env - The Worker's secrets and settings.
   * @param context - Keeps the Worker alive until the connection is closed.
   * @returns The API's response.
   */
  async fetch(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
    const db = openDatabase(env.DATABASE_URL);
    try {
      return await createApp(db, readSite(env)).fetch(request, env, context);
    } finally {
      context.waitUntil(db.$client.end());
    }
  },
};
