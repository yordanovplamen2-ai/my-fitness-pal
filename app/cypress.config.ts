import { defineConfig } from 'cypress';
import {
  deploySite,
  startSite,
  stopSite,
  switchOffServiceWorker,
} from './cypress/support/deployed-site';
import { findHostsInBuiltFiles } from './cypress/support/built-files';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4201',
    supportFile: 'cypress/support/e2e.ts',
    setupNodeEvents(on) {
      on('task', {
        deploySite,
        findHostsInBuiltFiles,
        startSite,
        stopSite,
        switchOffServiceWorker,
      });
    },
  },
});
