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

  static getBody() {
    return cy.get('body');
  }
}
