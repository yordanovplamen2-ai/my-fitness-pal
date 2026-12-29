import type { Language } from '@calorie-tracker/shared';
import { setLanguage } from '../support/device-language';

type ColorScheme = 'light' | 'dark';
type MenuItem = 'my-foods-link' | 'goals-link' | 'settings-link' | 'privacy-link' | 'sign-out';

export class ApplicationSteps {
  /**
   * Makes the browser report a device setting for light or dark.
   *
   * @param value - The setting to report.
   */
  static setDeviceColorScheme(value: ColorScheme) {
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Emulation.setEmulatedMedia',
        params: { features: [{ name: 'prefers-color-scheme', value }] },
      }),
    );
  }

  /**
   * Makes the browser report another language, for the rest of the test.
   *
   * @param value - The language, such as "bg-BG".
   */
  static setDeviceLanguage(value: string) {
    cy.on('window:before:load', (win) => setLanguage(win, value));
  }

  static expectLanguage(language: Language) {
    cy.get('html').should('have.attr', 'lang', language);
  }

  /**
   * Makes it another time of today in the app. Timers still run.
   *
   * @param hour - The hour in the browser's time zone.
   */
  static setHour(hour: number) {
    cy.clock().invoke('restore');
    cy.clock(new Date().setHours(hour, 0, 0, 0), ['Date']);
  }

  static getHeader() {
    return cy.get('[data-testid="app-header"]');
  }

  /** Opens the menu at the top right. */
  static openMenu() {
    cy.get('[data-testid="menu"]').click();
  }

  static getMenuItem(name: MenuItem) {
    return cy.get(`[data-automationid="${name}"]`);
  }

  static chooseInMenu(name: MenuItem) {
    this.openMenu();
    this.getMenuItem(name).click();
    // PrimeNG does not open the menu again while it is still closing.
    this.getMenuItem(name).should('not.exist');
  }

  static getBottomBar() {
    return cy.get('[data-testid="bottom-bar"]');
  }

  static followInBottomBar(name: 'today' | 'progress') {
    this.getBottomBar().find(`[data-testid="${name}-link"]`).click();
  }

  static expectNoSidewaysScrolling() {
    cy.document().should(({ documentElement }) => {
      expect(documentElement.scrollWidth).to.eq(documentElement.clientWidth);
    });
  }

  /**
   * Opens the address of a page, and waits until its title is there.
   *
   * @param path - The path, such as "/goals".
   */
  static visitPage(path: string) {
    cy.visit(path);
    cy.get('main h1').should('be.visible');
    cy.location('pathname').should('eq', path);
  }

  static findHostsInBuiltFiles() {
    return cy.task<string[]>('findHostsInBuiltFiles');
  }

  static getBody() {
    return cy.get('body');
  }
}
