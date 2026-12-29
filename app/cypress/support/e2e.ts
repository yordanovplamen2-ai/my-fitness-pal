import { setLanguage } from './device-language';
import { expectNoForeignRequests, watchForeignRequests } from './foreign-requests';
import { hideServiceWorker } from './service-worker';

// The tests must not depend on the language of the machine.
Cypress.on('window:before:load', (win) => setLanguage(win, 'en-GB'));

Cypress.on('window:before:load', hideServiceWorker);

// In every test, so that no page can have ads, analytics or trackers.
beforeEach(watchForeignRequests);
afterEach(expectNoForeignRequests);
