import { ApplicationSteps } from '../application.steps';

export class FoodSearchSteps {
  static open() {
    ApplicationSteps.getBottomBar().find('[data-testid="log-open"]').click();
    cy.get('[data-testid="search-foods"]').click();
  }

  static getTitle() {
    return cy.get('[data-testid="food-search-title"]');
  }

  static search(query: string) {
    cy.get('[data-testid="food-query"]').clear().type(query);
  }

  static getFoods() {
    return cy.get('[data-testid="food"]');
  }

  static getNoFoods() {
    return cy.get('[data-testid="no-foods"]');
  }

  static searchMore() {
    cy.get('[data-testid="search-more"]').click();
  }

  static addMissingFood() {
    cy.get('[data-testid="add-missing-food"] button').click();
  }

  static getMoreFoodsError() {
    return cy.get('[data-testid="more-foods-error"]');
  }

  static getChosenMeal() {
    return cy.get('[data-testid="chosen-meal"]');
  }

  static clear() {
    cy.get('[data-testid="food-query"]').clear();
  }

  static getNoFrequentFoods() {
    return cy.get('[data-testid="no-frequent-foods"]');
  }

  static getFrequentFood(name: string) {
    return cy.contains('[data-testid="frequent-food"]', name);
  }

  static addFrequentFood(name: string) {
    this.getFrequentFood(name).find('[data-testid="add-frequent-food"]').click();
  }

  static chooseMeal(name: string) {
    cy.get('[data-testid="log-meal-choice"]').select(name);
  }

  static getMealMissing() {
    return cy.get('[data-testid="meal-missing"]');
  }

  static getMealCalories() {
    return cy.get('[data-testid="log-bar-calories"]');
  }

  static finish() {
    cy.get('[data-testid="log-done"] button').click();
  }

  static getSource() {
    return cy.get('[data-testid="food-source"]');
  }
}
