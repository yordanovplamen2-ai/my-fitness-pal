import { ApplicationSteps } from '../application.steps';

export class DescribeSteps {
  static openDrawer() {
    ApplicationSteps.getBottomBar().find('[data-testid="log-open"]').click();
  }

  static getHint() {
    return cy.get('[data-testid="describe-hint"]');
  }

  static open() {
    cy.get('[data-testid="describe-it"]').click();
  }

  static chooseMeal(meal: string) {
    cy.get('[data-testid="describe-meal"]').select(meal);
  }

  static describe(text: string) {
    cy.get('[data-testid="description"]').clear();
    cy.get('[data-testid="description"]').type(text);
    cy.get('[data-testid="read-description"] button').click();
  }

  static getDescription() {
    return cy.get('[data-testid="description"]');
  }

  static getParts() {
    return cy.get('[data-testid="part"]');
  }

  static getPart(text: string) {
    return cy.contains('[data-testid="part"]', text);
  }

  static enterAmount(text: string, amount: string) {
    this.getPart(text).find('[data-testid="part-amount"]').clear();
    this.getPart(text).find('[data-testid="part-amount"]').type(amount);
  }

  static chooseFood(text: string, food: string) {
    this.getPart(text).find('[data-testid="choose-food"] button').click();
    this.getPart(text).find('[data-testid="picker-query"]').clear();
    this.getPart(text).find('[data-testid="picker-query"]').type(food);
    this.getPart(text).contains('[data-testid="food"]', food).click();
  }

  static getTotal() {
    return cy.get('[data-testid="draft-total"]');
  }

  static add() {
    cy.get('[data-testid="add-described"] button').click();
  }
}
