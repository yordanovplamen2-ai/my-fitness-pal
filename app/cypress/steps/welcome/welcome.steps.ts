export class WelcomeSteps {
  static visit() {
    cy.visit('/');
  }

  static getPage() {
    return cy.get('[data-testid="welcome"]');
  }

  static getText() {
    return this.getPage().find('[data-testid="welcome-text"]');
  }
}
