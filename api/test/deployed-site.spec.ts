import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { ExecutionContext } from 'hono';
import { describe, expect, it } from 'vitest';
import { unstable_readConfig as readConfig } from 'wrangler';
import { requireEnv } from '../src/env';
import devWorker from '../dev/worker';
import worker from '../src/worker';

const root = fileURLToPath(new URL('..', import.meta.url));
const configPath = `${root}/wrangler.jsonc`;

/** Lists the files of the fake Google in a bundle. */
async function findFakeFiles(entryPoint: string): Promise<string[]> {
  const { metafile } = await build({
    absWorkingDir: root,
    entryPoints: [entryPoint],
    bundle: true,
    write: false,
    metafile: true,
    platform: 'node',
    format: 'esm',
    logLevel: 'silent',
    // Part of the Worker's runtime.
    external: ['cloudflare:*'],
  });
  return Object.keys(metafile.inputs).filter((path) => path.startsWith('dev/'));
}

describe.each([
  ['live', 'live'],
  ['test', undefined],
])('the deployed %s site', (_, env) => {
  it('should not contain the test-only sign-in', async () => {
    const { main } = readConfig({ config: configPath, env });

    expect(await findFakeFiles(main ?? '')).toEqual([]);
  });

  it('should keep no log of visits, as the privacy page says', () => {
    const { observability, logpush } = readConfig({ config: configPath, env });

    expect(observability).toEqual({ enabled: false });
    expect(logpush).toBeFalsy();
  });
});

describe('the deployed Worker', () => {
  it('should be compared with one that has the test-only sign-in', async () => {
    expect(await findFakeFiles('dev/worker.ts')).toContain('dev/fake-google.ts');
  });

  it.each(['authorize', 'continue'])(
    'should not serve the test-only sign-in at %s',
    async (page) => {
      const env = {
        DATABASE_URL: requireEnv('DATABASE_URL'),
        SITE_OPEN: 'true',
      };
      const context = { waitUntil: () => {} } as unknown as ExecutionContext;

      const response = await worker.fetch(
        new Request(`http://localhost/api/fake-google/${page}`),
        env,
        context,
      );

      expect(response.status).toBe(401);
    },
  );
});

describe('the Worker with the test-only sign-in', () => {
  it.each([
    'https://calorie-tracker.pyordanov.workers.dev',
    'https://calorie-tracker-test.pyordanov.workers.dev',
  ])('should refuse everything if it is ever deployed to %s', async (origin) => {
    const env = { DATABASE_URL: requireEnv('DATABASE_URL'), SITE_OPEN: 'true' };
    const context = { waitUntil: () => {} } as unknown as ExecutionContext;

    for (const path of ['/api/site', '/api/auth/google/callback', '/api/fake-google/authorize']) {
      const response = await devWorker.fetch(new Request(origin + path), env, context);
      expect(response.status).toBe(404);
    }
  });
});
