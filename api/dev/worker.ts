import type { ExecutionContext } from 'hono';
import { type Env, handleRequest } from '../src/handle-request';
import { createFakeGoogle } from './fake-google';

/**
 * Runs the API with the fake Google on Cloudflare's local runtime, for the browser tests.
 *
 * It is never deployed: `api/wrangler.jsonc` names `src/worker.ts`.
 */
export default {
  async fetch(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
    const fake = createFakeGoogle();
    return (await fake.handle(request)) ?? handleRequest(request, env, context, fake.google);
  },
};
