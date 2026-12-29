import type { ExecutionContext } from 'hono';
import { type Env, handleRequest } from '../src/handle-request';
import { createFakeGoogle } from './fake-google';
import { createFakeOpenFoodFacts } from './fake-open-food-facts';
import { createFakeUsda } from './fake-usda';

/**
 * Runs the API with the fakes on Cloudflare's local runtime, for the browser tests.
 *
 * It is never deployed: `api/wrangler.jsonc` names `src/worker.ts`.
 */
export default {
  async fetch(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
    if (new URL(request.url).hostname !== 'localhost') {
      return new Response('Only for tests', { status: 404 });
    }
    const fake = createFakeGoogle();
    return (
      (await fake.handle(request)) ??
      handleRequest(
        request,
        env,
        context,
        fake.google,
        createFakeUsda().usda,
        createFakeOpenFoodFacts().openFoodFacts,
      )
    );
  },
};
