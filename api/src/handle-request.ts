import type { ExecutionContext } from 'hono';
import { createApp } from './app';
import type { Google, GoogleEnv } from './auth/google';
import { openDatabase } from './db/database';
import type { Usda, UsdaEnv } from './foods/usda';
import { readSite, type SiteEnv } from './site';

/** The Worker's secrets and settings. */
export interface Env extends SiteEnv, GoogleEnv, UsdaEnv {
  readonly DATABASE_URL: string;
}

/**
 * Answers one request with its own database connection, because Workers can't share one between requests.
 *
 * @param request - The request.
 * @param env - The Worker's secrets and settings.
 * @param context - Keeps the Worker alive until the connection is closed.
 * @param google - Google, or `undefined` without credentials.
 * @param usda - USDA, or `undefined` without a key.
 * @returns The API's response.
 */
export async function handleRequest(
  request: Request,
  env: Env,
  context: ExecutionContext,
  google: Google | undefined,
  usda: Usda | undefined,
): Promise<Response> {
  const db = openDatabase(env.DATABASE_URL);
  try {
    return await createApp(db, readSite(env), google, usda).fetch(request, env, context);
  } finally {
    context.waitUntil(db.$client.end());
  }
}
