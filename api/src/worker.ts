import type { ExecutionContext } from 'hono';
import { readGoogle } from './auth/google';
import { createOpenFoodFacts } from './foods/open-food-facts';
import { readUsda } from './foods/usda';
import { type Env, handleRequest } from './handle-request';
import { readSite } from './site';

/**
 * Runs the API on Cloudflare Workers.
 */
export default {
  fetch(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
    const openFoodFacts = createOpenFoodFacts(readSite(env));
    return handleRequest(request, env, context, readGoogle(env), readUsda(env), openFoodFacts);
  },
};
