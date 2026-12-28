import { createHash } from 'node:crypto';
import { createLocalJWKSet, type JSONWebKeySet, jwtVerify } from 'jose';
import { randomToken } from './token';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const TIMEOUT_MS = 10_000;

/** How to reach Google. Tests and local development replace it with a fake. */
export interface Google {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly authorizeUrl: string;
  readonly fetch: (url: string, init?: RequestInit) => Promise<Response>;
}

/** The credentials of the site. They are missing until the developer creates them. */
export interface GoogleEnv {
  readonly GOOGLE_CLIENT_ID?: string;
  readonly GOOGLE_CLIENT_SECRET?: string;
}

/** The secrets of one sign-in, which only the browser that started it knows. */
export interface SignInAttempt {
  readonly state: string;
  readonly nonce: string;
  readonly verifier: string;
}

export interface GoogleAccount {
  readonly googleId: string;
  readonly email: string;
}

/** A sign-in that Google or our checks refused. */
export class SignInError extends Error {
  override readonly name = 'SignInError';

  constructor(readonly code: string) {
    super(code);
  }
}

/**
 * Reads the Google credentials.
 *
 * @param env - The settings.
 * @returns The real Google, or `undefined` when a credential is missing.
 */
export function readGoogle(env: GoogleEnv): Google | undefined {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return undefined;
  }
  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    // Workers refuse a `fetch` that is called as a method of another object.
    fetch: (url, init) => fetch(url, init),
  };
}

/**
 * Creates the secrets of a new sign-in.
 *
 * @returns The secrets.
 */
export function createAttempt(): SignInAttempt {
  return { state: randomToken(), nonce: randomToken(), verifier: randomToken() };
}

/**
 * Builds the address of Google's sign-in page.
 *
 * @param google - Google.
 * @param redirectUri - Where Google sends the browser back to.
 * @param attempt - The secrets of this sign-in.
 * @returns The address.
 */
export function buildAuthorizeUrl(
  google: Google,
  redirectUri: string,
  attempt: SignInAttempt,
): string {
  const query = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email',
    state: attempt.state,
    nonce: attempt.nonce,
    code_challenge: createHash('sha256').update(attempt.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    // Without it, signing in after a sign-out opens the last account without asking.
    prompt: 'select_account',
  });
  return `${google.authorizeUrl}?${query}`;
}

/**
 * Exchanges the code from Google for the account that signed in.
 *
 * @param google - Google.
 * @param redirectUri - The address that was sent to Google at the start.
 * @param code - The code from Google.
 * @param attempt - The secrets of this sign-in.
 * @returns The account.
 * @throws SignInError when Google refuses the code, or its answer is not for this sign-in.
 * @throws JOSEError when the ID token is not valid.
 */
export async function readAccount(
  google: Google,
  redirectUri: string,
  code: string,
  attempt: SignInAttempt,
): Promise<GoogleAccount> {
  const { id_token: idToken } = await requestJson<{ id_token?: string }>(google, TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: google.clientId,
      client_secret: google.clientSecret,
      redirect_uri: redirectUri,
      code,
      code_verifier: attempt.verifier,
    }),
  });
  if (!idToken) {
    throw new SignInError('id_token_missing');
  }
  const keys = await requestJson<JSONWebKeySet>(google, KEYS_URL);
  const { payload } = await jwtVerify(idToken, createLocalJWKSet(keys), {
    algorithms: ['RS256'],
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: google.clientId,
    requiredClaims: ['exp', 'iat'],
    clockTolerance: 30,
  });
  if (payload.nonce !== attempt.nonce) {
    throw new SignInError('nonce_mismatch');
  }
  if (!payload.sub || typeof payload.email !== 'string' || !payload.email) {
    throw new SignInError('account_missing');
  }
  return { googleId: payload.sub, email: payload.email };
}

/**
 * Reads an error code from Google, such as `invalid_client`.
 *
 * @param error - What Google sent.
 * @returns The code, or `undefined` when it is something else, which must not reach the logs.
 */
export function readErrorCode(error: unknown): string | undefined {
  return typeof error === 'string' && /^[a-z_]{1,40}$/.test(error) ? error : undefined;
}

async function requestJson<T>(google: Google, url: string, init?: RequestInit): Promise<T> {
  const response = await google.fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
    throw new SignInError(readErrorCode(body?.error) ?? `google_${response.status}`);
  }
  return (await response.json()) as T;
}
