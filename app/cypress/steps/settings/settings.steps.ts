export class SettingsSteps {
  static open() {
    cy.get('[data-testid="settings-link"]').click();
  }

  static getTitle() {
    return cy.get('[data-testid="settings-title"]');
  }

  static startDeletion() {
    cy.get('[data-testid="delete-account"] button').click();
  }

  static getConfirmation() {
    return cy.get('[data-testid="delete-account-text"]');
  }

  static cancelDeletion() {
    cy.get('[data-testid="delete-account-cancel"] button').click();
  }

  static confirmDeletion() {
    cy.get('[data-testid="delete-account-confirm"] button').click();
  }
}
