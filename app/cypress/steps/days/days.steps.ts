export class DaysSteps {
  static getDays() {
    return cy.get('[data-testid="day"]');
  }

  static getSelected() {
    return cy.get('[data-testid="day"][aria-current="page"]');
  }

  static openWeekBefore() {
    cy.get('[data-testid="week-before"]').click();
  }

  static openWeekAfter() {
    cy.get('[data-testid="week-after"]').click();
  }

  static getBackToToday() {
    return cy.get('[data-testid="back-to-today"]');
  }

  /** Follows the date on the page of a meal or the search. */
  static openShownDay() {
    cy.get('[data-testid="day-link"]').click();
  }
}
