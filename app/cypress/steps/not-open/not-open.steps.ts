/** The local Worker with the settings of the live site. */
const LIVE_URL = 'http://localhost:4202';

export class NotOpenSteps {
  static visit(path = '/') {
    cy.visit(`${LIVE_URL}${path}`);
  }

  static requestWelcome() {
    return cy.request({ url: `${LIVE_URL}/api/welcome`, failOnStatusCode: false });
  }

  static getPage() {
    return cy.get('[data-testid="not-open"]');
  }

  static getTitle() {
    return this.getPage().find('[data-testid="not-open-title"]');
  }
}
