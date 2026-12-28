import type { createFakeGoogle } from '../dev/fake-google';

const ORIGIN = 'https://calories.test';

/** An app that answers requests, as Hono's does. */
interface App {
  request(url: string, init?: RequestInit): Response | Promise<Response>;
}

/**
 * Creates a browser that keeps cookies between requests and does not follow redirects.
 *
 * @param app - The API.
 * @returns The browser.
 */
export function createBrowser(app: App) {
  const cookies = new Map<string, string>();

  async function request(path: string, init: RequestInit = {}): Promise<Response> {
    const response = await app.request(new URL(path, ORIGIN).href, {
      ...init,
      headers: {
        Origin: ORIGIN,
        Cookie: [...cookies].map((cookie) => cookie.join('=')).join('; '),
        ...init.headers,
      },
    });
    for (const line of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
      if (line.includes('Max-Age=0')) {
        cookies.delete(name);
      } else {
        cookies.set(name, value);
      }
    }
    return response;
  }

  /**
   * Opens Google's sign-in page.
   *
   * @returns The query that the API sent to Google.
   */
  async function startSignIn(): Promise<URLSearchParams> {
    const location = (await request('/api/auth/google')).headers.get('Location');
    return new URL(location ?? '', ORIGIN).searchParams;
  }

  /**
   * Signs in with Google.
   *
   * @param fake - The fake Google.
   * @param account - The Google account.
   * @returns The API's answer when Google sends the browser back.
   */
  async function signIn(
    fake: ReturnType<typeof createFakeGoogle>,
    account = { sub: '1001', email: 'ana@example.com' },
  ): Promise<Response> {
    return request(fake.approve(await startSignIn(), account));
  }

  return { cookies, request, startSignIn, signIn };
}
