import { setLanguage } from './device-language';

// The tests must not depend on the language of the machine.
Cypress.on('window:before:load', (win) => setLanguage(win, 'en-GB'));
