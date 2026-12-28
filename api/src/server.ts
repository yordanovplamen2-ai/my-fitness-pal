import { serve } from '@hono/node-server';
import { createApp } from './app';
import { openDatabase } from './db/database';
import { requireEnv } from './env';
import { readSite } from './site';

const db = openDatabase(requireEnv('DATABASE_URL'));
const port = Number(requireEnv('PORT'));

serve({ fetch: createApp(db, readSite(process.env)).fetch, port, hostname: '127.0.0.1' }, () => {
  console.log(`API listening on http://127.0.0.1:${port}`);
});
