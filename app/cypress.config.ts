import { defineConfig } from 'cypress';
import { findHostsInBuiltFiles } from './cypress/support/built-files';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4201',
    supportFile: 'cypress/support/e2e.ts',
    setupNodeEvents(on) {
      on('task', { findHostsInBuiltFiles });
    },
  },
});
