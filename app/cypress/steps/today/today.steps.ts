import type { Meal } from '@calorie-tracker/shared';

export class TodaySteps {
  static getTitle() {
    return cy.get('[data-testid="today-title"]');
  }

  static getSetGoals() {
    return cy.get('[data-testid="set-goals"]');
  }

  static getCard(name: 'calories' | 'protein' | 'carbs' | 'fat' | 'fibre' | Meal) {
    return cy.get(`[data-testid="${name}"]`);
  }

  static log(meal: Meal) {
    this.getCard(meal).find('[data-testid="log-meal"]').click();
  }

  static open(meal: Meal) {
    this.getCard(meal).find('[data-testid="open-meal"]').click();
  }

  static openBreakdown() {
    cy.get('[data-testid="breakdown"] summary').click();
  }
}
