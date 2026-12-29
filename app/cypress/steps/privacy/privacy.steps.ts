export class PrivacySteps {
  static visit() {
    cy.visit('/privacy');
  }

  /** Follows the link next to the sign-in and in the consent step. */
  static followLink() {
    cy.get('[data-testid="privacy-link"]').click();
  }

  static getPage() {
    return cy.get('[data-testid="privacy"]');
  }

  static getTitle() {
    return cy.get('[data-testid="privacy-title"]');
  }

  static goBack() {
    cy.get('[data-testid="privacy-back"] button').click();
  }
}
