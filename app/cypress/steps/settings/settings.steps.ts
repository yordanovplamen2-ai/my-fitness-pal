import type { Language } from '@calorie-tracker/shared';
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

  static chooseLanguage(language: Language) {
    cy.get(`[data-testid="language-${language}"] label`).click();
  }

  static togglePreselectMeal() {
    cy.get('[data-testid="preselect-meal"] label').click();
  }

  static getPreselectMeal() {
    return cy.get('[data-testid="preselect-meal"] input');
  }

  static exportData() {
    cy.get('[data-testid="export"] button').click();
  }

  static readExport() {
    return cy.readFile('cypress/downloads/calorie-tracker-export.json');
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
