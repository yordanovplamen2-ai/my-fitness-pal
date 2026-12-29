import { serve } from '@hono/node-server';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createFakeGoogle } from './fake-google';
import { createFakeOpenFoodFacts } from './fake-open-food-facts';
import { createFakeUsda } from './fake-usda';

const db = openDatabase(requireEnv('DATABASE_URL'));
const port = Number(requireEnv('PORT'));
const fake = createFakeGoogle();
const app = createApp(
  db,
  readSite(process.env),
  fake.google,
  createFakeUsda().usda,
  createFakeOpenFoodFacts().openFoodFacts,
);

serve(
  {
    fetch: async (request) => (await fake.handle(request)) ?? app.fetch(request),
    port,
    hostname: '127.0.0.1',
  },
  () => console.log(`API listening on http://127.0.0.1:${port}`),
);
