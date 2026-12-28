import { ApplicationSteps } from '../application.steps';

export class SettingsSteps {
  static open() {
    ApplicationSteps.chooseInMenu('settings-link');
  }

  static getTitle() {
    return cy.get('[data-testid="settings-title"]');
  }

  static getEmail() {
    return cy.get('[data-testid="settings-email"]');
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
