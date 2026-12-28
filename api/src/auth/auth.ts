import type { SignInProblem } from '@calorie-tracker/shared';
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import type { Database } from '../db/database';
import { logError } from '../errors';
import {
  buildAuthorizeUrl,
  createAttempt,
  type Google,
  readAccount,
  readErrorCode,
  type SignInAttempt,
  SignInError,
} from './google';
import { endSession, findUser, SESSION_SECONDS, startSession, type User } from './sessions';

const SESSION_COOKIE = 'session';
const ATTEMPT_COOKIE = 'sign-in';
const ATTEMPT_SECONDS = 10 * 60;

// The `__Host-` prefix keeps other sites on the same domain from setting these cookies.
// Lax, because Strict would leave out the attempt when Google sends the browser back.
const COOKIE = {
  prefix: 'host',
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'Lax',
} as const;

/** What the endpoints for user data can read from the request. */
export interface UserEnv {
  Variables: { user: User };
}

/**
 * Builds the endpoints that sign in and out. They need no session.
 *
 * @param db - The database.
 * @param google - Google, or `undefined` without credentials.
 * @returns The endpoints, relative to `/api`.
 */
export function createAuthRoutes(db: Database, google: Google | undefined) {
  const app = new Hono();

  app.get('/auth/google', (c) => {
    if (!google) {
      return redirectWithProblem(c, 'unavailable');
    }
    const attempt = createAttempt();
    setCookie(c, ATTEMPT_COOKIE, [attempt.state, attempt.nonce, attempt.verifier].join('.'), {
      ...COOKIE,
      maxAge: ATTEMPT_SECONDS,
    });
    return c.redirect(buildAuthorizeUrl(google, callbackUrl(c), attempt));
  });

  app.get('/auth/google/callback', async (c) => {
    const attempt = readAttempt(c);
    deleteCookie(c, ATTEMPT_COOKIE, COOKIE);
    if (!google) {
      return redirectWithProblem(c, 'unavailable');
    }
    try {
      const { state, code, error } = c.req.query();
      if (!attempt || state !== attempt.state) {
        throw new SignInError('state_mismatch');
      }
      if (error === 'access_denied') {
        return redirectWithProblem(c, 'cancelled');
      }
      if (!code) {
        throw new SignInError(readErrorCode(error) ?? 'code_missing');
      }
      const account = await readAccount(google, callbackUrl(c), code, attempt);
      const token = await startSession(db, account, readSessionToken(c));
      setCookie(c, SESSION_COOKIE, token, { ...COOKIE, maxAge: SESSION_SECONDS });
      return c.redirect('/');
    } catch (error) {
      logError('Sign-in failed', error);
      return redirectWithProblem(c, 'failed');
    }
  });

  app.delete('/session', async (c) => {
    const token = readSessionToken(c);
    if (token) {
      await endSession(db, token);
      deleteSessionCookie(c);
    }
    return c.body(null, 204);
  });

  return app;
}

/**
 * Refuses requests without a valid session, and passes the user on to the endpoint.
 *
 * @param db - The database.
 * @returns The middleware.
 */
export function requireUser(db: Database): MiddlewareHandler<UserEnv> {
  return async (c, next) => {
    const token = readSessionToken(c);
    const user = token && (await findUser(db, token));
    if (!user) {
      throw new HTTPException(401, { message: 'Sign in first' });
    }
    c.set('user', user);
    return next();
  };
}

/**
 * Refuses a request from a tab that still shows another user, who signed in earlier.
 *
 * @param c - The request.
 * @param userId - The user that the tab shows.
 * @throws HTTPException when it is not the signed-in user.
 */
export function requireSameUser(c: Context<UserEnv>, userId: string | undefined): void {
  if (userId !== c.var.user.id) {
    throw new HTTPException(409, { message: 'Another user is signed in' });
  }
}

/**
 * Refuses changes that another site asks the browser to make.
 *
 * SameSite cookies are not enough, because the test and the live site share a domain.
 */
export const requireSameOrigin: MiddlewareHandler = (c, next) => {
  const safe = ['GET', 'HEAD', 'OPTIONS'].includes(c.req.method);
  if (!safe && c.req.header('Origin') !== new URL(c.req.url).origin) {
    throw new HTTPException(403, { message: 'Requests from other sites are refused' });
  }
  return next();
};

/**
 * Makes the browser forget its session.
 *
 * @param c - The request.
 */
export function deleteSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, COOKIE);
}

function readSessionToken(c: Context): string | undefined {
  return getCookie(c, SESSION_COOKIE, 'host');
}

function readAttempt(c: Context): SignInAttempt | undefined {
  const [state, nonce, verifier] = getCookie(c, ATTEMPT_COOKIE, 'host')?.split('.') ?? [];
  return state && nonce && verifier ? { state, nonce, verifier } : undefined;
}

function callbackUrl(c: Context): string {
  return new URL('/api/auth/google/callback', c.req.url).href;
}

function redirectWithProblem(c: Context, problem: SignInProblem): Response {
  return c.redirect(`/?signInProblem=${problem}`);
}
