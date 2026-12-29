export class SavedMealsSteps {
  static getSavedMeals() {
    return cy.get('[data-testid="saved-meal"]');
  }

  static startAdding() {
    cy.get('[data-testid="add-saved-meal"]').click();
  }

  static startFromMeal() {
    cy.get('[data-testid="save-meal"]').click();
  }

  static enterName(name: string) {
    cy.get('[data-testid="saved-meal-name"]').clear();
    cy.get('[data-testid="saved-meal-name"]').type(name);
  }

  static addFood(query: string) {
    cy.get('[data-testid="picker-query"]').type(query);
    cy.get('[data-testid="food"]').first().click();
    cy.get('[data-testid="food"]').should('not.exist');
  }

  static getFoods() {
    return cy.get('[data-testid="saved-meal-food"]');
  }

  static enterAmount(food: string, amount: string) {
    cy.contains('[data-testid="saved-meal-food"]', food).find('input').clear();
    cy.contains('[data-testid="saved-meal-food"]', food).find('input').type(amount);
  }

  static getTotal() {
    return cy.get('[data-testid="saved-meal-total"]');
  }

  static save() {
    cy.get('[data-testid="saved-meal-save"] button').click();
  }

  static delete() {
    cy.get('[data-testid="delete-saved-meal"] button').click();
    cy.get('[data-testid="delete-saved-meal-confirm"] button').click();
  }
}
