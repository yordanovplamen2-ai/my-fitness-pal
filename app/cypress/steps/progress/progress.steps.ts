import type { Period } from '@calorie-tracker/shared';

export class ProgressSteps {
  static getTitle() {
    return cy.get('[data-testid="progress-title"]');
  }

  static getSummary() {
    return cy.get('[data-testid="trend-summary"]');
  }

  static getChart() {
    return cy.get('[data-testid="weight-chart"]');
  }

  static getDots() {
    return cy.get('[data-testid="weight-dot"]');
  }

  static getTargetLine() {
    return cy.get('[data-testid="target-line"]');
  }

  static getWeight() {
    return cy.get('[data-testid="weight"]');
  }

  static choosePeriod(period: Period) {
    cy.get(`[data-testid="period-${period}"] label`).click();
  }

  static chooseDay(day: string) {
    cy.get('[data-testid="weight-date-month"]').select(day.slice(0, 7));
    cy.get('[data-testid="weight-date-day"]').select(day);
  }

  static logWeight(kilograms: string) {
    this.getWeight().clear();
    this.getWeight().type(kilograms);
    cy.get('[data-testid="weight-save"] button').click();
    cy.get('[data-testid="weight-saved"]').should('be.visible');
  }

  static removeWeight() {
    cy.get('[data-testid="weight-remove"] button').click();
  }

  static undo() {
    cy.get('[data-testid="undo"] button').click();
  }

  static setTarget(kilograms: string) {
    cy.get('[data-testid="target-weight"]').clear();
    cy.get('[data-testid="target-weight"]').type(kilograms);
    cy.get('[data-testid="target-save"] button').click();
    cy.get('[data-testid="target-saved"]').should('be.visible');
  }

  static removeTarget() {
    cy.get('[data-testid="target-remove"] button').click();
  }

  static openTable() {
    cy.get('[data-testid="weight-table"] summary').click();
  }

  static getRows() {
    return cy.get('[data-testid="weight-table"] tbody tr');
  }

  static getAveragesBasis() {
    return cy.get('[data-testid="averages-basis"]');
  }

  static getAverages() {
    return cy.get('[data-testid="averages-table"]');
  }

  static getCalorieBars() {
    return cy.get('[data-testid="calorie-bar"]');
  }

  static getTodayBar() {
    return cy.get('[data-testid="today-bar"]');
  }

  static getGoalLine() {
    return cy.get('[data-testid="goal-line"]');
  }

  static openCalorieTable() {
    cy.get('[data-testid="calorie-table"] summary').click();
  }

  static getCalorieRows() {
    return cy.get('[data-testid="calorie-table"] tbody tr');
  }

  static getOffer() {
    return cy.get('[data-testid="goal-offer"]');
  }

  static getOfferRow(nutrient: 'Calories' | 'Protein') {
    return cy.contains('[data-testid="goal-offer-table"] tr', nutrient);
  }

  static acceptOffer() {
    cy.get('[data-testid="goal-offer-accept"] button').click();
    cy.get('[data-testid="goal-offer-accepted"]').should('be.visible');
  }

  static dismissOffer() {
    cy.get('[data-testid="goal-offer-dismiss"] button').click();
    cy.get('[data-testid="goal-offer-dismissed"]').should('be.visible');
  }
}
