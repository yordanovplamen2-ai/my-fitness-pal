import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { ExecutionContext } from 'hono';
import { describe, expect, it } from 'vitest';
import { unstable_readConfig as readConfig } from 'wrangler';
import { requireEnv } from '../src/env';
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
});

describe('the deployed Worker', () => {
  it('should be compared with one that has the test-only sign-in', async () => {
    expect(await findFakeFiles('dev/worker.ts')).toContain('dev/fake-google.ts');
  });

  it.each(['authorize', 'continue'])(
    'should not serve the test-only sign-in at %s, whatever its settings',
    async (page) => {
      const env = {
        DATABASE_URL: requireEnv('DATABASE_URL'),
        SITE_OPEN: 'true',
        FAKE_GOOGLE: 'true',
        NODE_ENV: 'test',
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
