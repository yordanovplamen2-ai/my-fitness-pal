export class NotFoundSteps {
  static visit() {
    cy.visit('/unknown');
  }

  static getTitle() {
    return cy.get('[data-testid="not-found-title"]');
  }

  static followLink() {
    cy.get('[data-testid="not-found-link"]').click();
  }
}
