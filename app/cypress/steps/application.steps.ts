type ColorScheme = 'light' | 'dark';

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

  static getHeader() {
    return cy.get('[data-testid="app-header"]');
  }

  /** Opens the menu at the top right. */
  static openMenu() {
    cy.get('[data-testid="menu"]').click();
  }

  static getMenuItem(name: 'goals-link' | 'settings-link' | 'sign-out') {
    return cy.get(`[data-automationid="${name}"]`);
  }

  static chooseInMenu(name: 'goals-link' | 'settings-link' | 'sign-out') {
    this.openMenu();
    this.getMenuItem(name).click();
  }

  static getBottomBar() {
    return cy.get('[data-testid="bottom-bar"]');
  }

  static followInBottomBar(name: 'today' | 'log' | 'progress') {
    this.getBottomBar().find(`[data-testid="${name}-link"]`).click();
  }

  static expectNoSidewaysScrolling() {
    cy.document().should(({ documentElement }) => {
      expect(documentElement.scrollWidth).to.eq(documentElement.clientWidth);
    });
  }

  static getBody() {
    return cy.get('body');
  }
}
