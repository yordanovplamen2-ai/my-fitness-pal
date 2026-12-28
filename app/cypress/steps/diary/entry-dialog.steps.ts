import type { Meal } from '@calorie-tracker/shared';

export class EntryDialogSteps {
  static getDialog() {
    return cy.get('[data-testid="entry-dialog"]');
  }

  static enterAmount(value: string) {
    cy.get('[data-testid="amount"]').clear();
    cy.get('[data-testid="amount"]').type(value);
  }

  static chooseUnit(name: string) {
    cy.get('[data-testid="serving"]').select(name);
  }

  static chooseMeal(meal: Meal) {
    cy.get(`[data-testid="meal-${meal}"] label`).click();
  }

  static getMeal(meal: Meal) {
    return cy.get(`[data-testid="meal-${meal}"] input`);
  }

  static getCalories() {
    return cy.get('[data-testid="amount-calories"]');
  }

  static getSubmitButton() {
    return cy.get('[data-testid="entry-submit"] button');
  }

  static submit() {
    this.getSubmitButton().click();
  }
}
