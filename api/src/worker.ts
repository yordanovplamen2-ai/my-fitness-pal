import type { ExecutionContext } from 'hono';
import { readGoogle } from './auth/google';
import { readUsda } from './foods/usda';
import { type Env, handleRequest } from './handle-request';

/**
 * Runs the API on Cloudflare Workers.
 */
export default {
  fetch(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
    return handleRequest(request, env, context, readGoogle(env), readUsda(env));
  },
};
