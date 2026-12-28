import { createHash } from 'node:crypto';
import { html } from 'hono/html';
import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from 'jose';
import type { Google } from '../src/auth/google';

const AUTHORIZE_PATH = '/api/fake-google/authorize';
const CONTINUE_PATH = '/api/fake-google/continue';
const KEY_ID = 'fake';

/** What a code from the fake Google stands for. It travels inside the code, so nothing is stored. */
interface Grant {
  readonly sub: string;
  readonly email: string;
  readonly nonce: string | null;
  readonly challenge: string | null;
  readonly redirectUri: string;
}

/** Ways to make the fake Google answer wrongly. */
export interface FakeGoogleFaults {
  /** Claims that replace the right ones in the ID token. `undefined` leaves one out. */
  readonly claims?: JWTPayload;
  /** Signs the ID token with a key that is not published. */
  readonly wrongKey?: boolean;
  /** Answers instead of the token endpoint. */
  readonly tokenResponse?: () => Response;
}

/**
 * Creates a Google where anyone signs in with any email, for tests and local development.
 *
 * Nothing in `src` may import it, so it is never part of a deployed site.
 *
 * @param faults - Ways to make it answer wrongly.
 * @returns The Google to sign in with, its sign-in page, and a way to sign in without that page.
 */
export function createFakeGoogle(faults: FakeGoogleFaults = {}) {
  let keys: ReturnType<typeof generateKeyPair> | undefined;
  const getKeys = () => (keys ??= generateKeyPair('RS256'));

  const google: Google = {
    clientId: 'fake-client-id',
    clientSecret: 'fake-client-secret',
    authorizeUrl: AUTHORIZE_PATH,
    fetch: async (url, init) => {
      switch (url) {
        case 'https://oauth2.googleapis.com/token':
          return faults.tokenResponse?.() ?? (await exchangeCode(init?.body as URLSearchParams));
        case 'https://www.googleapis.com/oauth2/v3/certs': {
          const { publicKey } = await getKeys();
          return Response.json({ keys: [{ ...(await exportJWK(publicKey)), kid: KEY_ID }] });
        }
        default:
          throw new Error(`The fake Google has no ${url}`);
      }
    },
  };

  async function exchangeCode(form: URLSearchParams): Promise<Response> {
    if (
      form.get('client_id') !== google.clientId ||
      form.get('client_secret') !== google.clientSecret
    ) {
      return Response.json({ error: 'invalid_client' }, { status: 401 });
    }
    const grant = JSON.parse(Buffer.from(form.get('code') ?? '', 'base64url').toString()) as Grant;
    const challenge = createHash('sha256')
      .update(form.get('code_verifier') ?? '')
      .digest('base64url');
    if (
      form.get('grant_type') !== 'authorization_code' ||
      form.get('redirect_uri') !== grant.redirectUri ||
      challenge !== grant.challenge
    ) {
      return Response.json({ error: 'invalid_grant' }, { status: 400 });
    }
    const now = Math.floor(Date.now() / 1000);
    const { privateKey } = await (faults.wrongKey ? generateKeyPair('RS256') : getKeys());
    const idToken = await new SignJWT({
      iss: 'https://accounts.google.com',
      aud: google.clientId,
      iat: now,
      exp: now + 3600,
      sub: grant.sub,
      email: grant.email,
      nonce: grant.nonce,
      ...faults.claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
      .sign(privateKey);
    return Response.json({ id_token: idToken });
  }

  /**
   * Signs in at the fake Google.
   *
   * @param query - The query that our API sent to the sign-in page.
   * @param account - The account.
   * @returns The address that Google sends the browser back to.
   */
  function approve(query: URLSearchParams, account: { sub: string; email: string }): string {
    const grant: Grant = {
      ...account,
      nonce: query.get('nonce'),
      challenge: query.get('code_challenge'),
      redirectUri: query.get('redirect_uri') ?? '',
    };
    return answer(query, { code: Buffer.from(JSON.stringify(grant)).toString('base64url') });
  }

  /**
   * Serves the fake sign-in page.
   *
   * @param request - Any request to the API.
   * @returns The page, or `undefined` when the request is not for the fake Google.
   */
  async function handle(request: Request): Promise<Response | undefined> {
    const { hostname, pathname, searchParams } = new URL(request.url);
    if (!['localhost', '127.0.0.1'].includes(hostname)) {
      return undefined;
    }
    if (pathname === AUTHORIZE_PATH) {
      const page = await signInPage(searchParams.toString());
      return new Response(page.toString(), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    if (pathname === CONTINUE_PATH) {
      const query = new URLSearchParams(searchParams.get('query') ?? '');
      const email = searchParams.get('email') ?? '';
      return new Response(null, {
        status: 302,
        headers: {
          Location: searchParams.has('cancel')
            ? answer(query, { error: 'access_denied' })
            : approve(query, { sub: `fake-${email}`, email }),
        },
      });
    }
    return undefined;
  }

  return { google, approve, handle };
}

function answer(query: URLSearchParams, parameters: Record<string, string>): string {
  const url = new URL(query.get('redirect_uri') ?? '');
  url.search = new URLSearchParams({ ...parameters, state: query.get('state') ?? '' }).toString();
  return url.href;
}

function signInPage(query: string) {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width" />
        <title>Fake Google</title>
      </head>
      <body>
        <h1>Fake Google</h1>
        <form action="${CONTINUE_PATH}">
          <input type="hidden" name="query" value="${query}" />
          <label>Email <input name="email" type="email" value="user@example.com" /></label>
          <button>Sign in</button>
          <button name="cancel" value="true" formnovalidate>Cancel</button>
        </form>
      </body>
    </html>`;
}
