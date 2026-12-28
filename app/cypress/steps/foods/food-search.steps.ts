import { ApplicationSteps } from '../application.steps';

export class FoodSearchSteps {
  static open() {
    ApplicationSteps.followInBottomBar('log');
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

  static getSource() {
    return cy.get('[data-testid="food-source"]');
  }
}
