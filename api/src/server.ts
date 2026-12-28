import { serve } from '@hono/node-server';
import { createApp } from './app';
import { openDatabase } from './db/database';
import { requireEnv } from './env';

const db = openDatabase(requireEnv('DATABASE_URL'));
const port = Number(requireEnv('PORT'));

serve({ fetch: createApp(db).fetch, port, hostname: '127.0.0.1' }, () => {
  console.log(`API listening on http://127.0.0.1:${port}`);
});
