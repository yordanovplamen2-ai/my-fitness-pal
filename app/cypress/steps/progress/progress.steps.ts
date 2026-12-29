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
    cy.get('[data-testid="weight-day"]').type(day);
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
}
