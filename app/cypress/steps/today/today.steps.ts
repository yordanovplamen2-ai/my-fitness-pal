export class TodaySteps {
  static getTitle() {
    return cy.get('[data-testid="today-title"]');
  }

  static getSetGoals() {
    return cy.get('[data-testid="set-goals"]');
  }

  static getCard(
    name: 'calories' | 'protein' | 'carbs' | 'fat' | 'breakfast' | 'lunch' | 'dinner' | 'snacks',
  ) {
    return cy.get(`[data-testid="${name}"]`);
  }

  static log(meal: 'breakfast' | 'lunch' | 'dinner' | 'snacks') {
    this.getCard(meal).find('[data-testid="log-meal"]').click();
  }
}
