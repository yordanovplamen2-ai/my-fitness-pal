import type { Meal } from '@calorie-tracker/shared';

export class CopyDialogSteps {
  static openForMeal() {
    cy.get('[data-testid="copy-meal"]').click();
  }

  static openForDay() {
    cy.get('[data-testid="copy-day"]').click();
  }

  static getDialog() {
    return cy.get('[data-testid="copy-dialog"]');
  }

  /**
   * Chooses the day to copy to.
   *
   * @param day - The date, as `YYYY-MM-DD`.
   */
  static chooseDate(day: string) {
    cy.get('[data-testid="copy-date-month"]').select(day.slice(0, 7));
    cy.get('[data-testid="copy-date-day"]').select(day);
  }

  static chooseMeal(meal: Meal) {
    this.getDialog().find(`[data-testid="meal-${meal}"] label`).click();
  }

  static submit() {
    cy.get('[data-testid="copy-submit"] button').click();
    this.getDialog().should('not.exist');
  }
}
