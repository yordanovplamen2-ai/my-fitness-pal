type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export class AddFoodSteps {
  static getForm() {
    return cy.get('[data-testid="add-food"]');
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

  static getCalories() {
    return cy.get('[data-testid="amount-calories"]');
  }

  static getAddButton() {
    return cy.get('[data-testid="add-food-submit"] button');
  }

  static add() {
    this.getAddButton().click();
  }

  static getAdded() {
    return cy.get('[data-testid="added"]');
  }

  static undo() {
    cy.get('[data-testid="undo"] button').click();
  }
}
