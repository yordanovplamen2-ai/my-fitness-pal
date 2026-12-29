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

  static save() {
    cy.get('[data-testid="saved-meal-save"] button').click();
  }

  static delete() {
    cy.get('[data-testid="delete-saved-meal"] button').click();
    cy.get('[data-testid="delete-saved-meal-confirm"] button').click();
  }

  static toggleSeveralPortions() {
    cy.get('[data-testid="several-portions"] input').click();
  }

  static getPortions() {
    return cy.get('[data-testid="saved-meal-portions"]');
  }

  static enterPortions(portions: string) {
    this.getPortions().clear();
    this.getPortions().type(portions);
  }

  static enterCookedWeight(grams: string) {
    cy.get('[data-testid="saved-meal-cooked"]').type(grams);
  }

  static getPortion() {
    return cy.get('[data-testid="saved-meal-portion"]');
  }

  /** Saves the foods of an entry. */
  static saveLogged() {
    cy.get('[data-testid="logged-saved-meal-save"] button').click();
  }
}
