import { DrizzleQueryError } from 'drizzle-orm';

/**
 * Logs an error without its message, because messages can quote user data.
 *
 * @param what - What failed.
 * @param error - The error.
 */
export function logError(what: string, error: unknown): void {
  console.error(what, JSON.stringify(describe(error)));
}

function describe(error: unknown): object {
  if (!(error instanceof Error)) {
    return { name: typeof error };
  }
  const { code, constraint } = error as { code?: unknown; constraint?: unknown };
  const messageStart = error.stack?.indexOf(error.message) ?? -1;
  return {
    name: error.name,
    code,
    constraint,
    // The query has placeholders. Its values are only in the message and in `params`.
    query: error instanceof DrizzleQueryError ? error.query : undefined,
    stack:
      messageStart < 0 ? undefined : error.stack?.slice(messageStart + error.message.length).trim(),
    cause: error.cause === undefined ? undefined : describe(error.cause),
  };
}
