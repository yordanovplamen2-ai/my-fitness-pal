import { loadEnvFile } from 'node:process';
import { defineConfig } from 'vitest/config';

loadEnvFile(new URL('.env.test', import.meta.url));

export default defineConfig({
  test: {
    globalSetup: './test/global-setup.ts',
    // The files share one database and delete each other's users.
    fileParallelism: false,
  },
});
