export class MealSteps {
  static getTitle() {
    return cy.get('[data-testid="meal-title"]');
  }

  static getTotal() {
    return cy.get('[data-testid="meal-total"]');
  }

  static getEntries() {
    return cy.get('[data-testid="entry"]');
  }

  static getNoEntries() {
    return cy.get('[data-testid="no-entries"]');
  }

  static change(name: string) {
    this.getEntry(name).find('[data-testid="change-entry"]').click();
  }

  static remove(name: string) {
    this.getEntry(name).find('[data-testid="remove-entry"]').click();
  }

  private static getEntry(name: string) {
    return this.getEntries().contains('[data-testid="entry"]', name);
  }
}
