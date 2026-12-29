import type { Activity, Aim, Sex } from '@calorie-tracker/shared';

type TextField = 'age' | 'height' | 'wizard-weight';

export class GoalWizardSteps {
  static getPage() {
    return cy.get('[data-testid="goal-wizard"]');
  }

  /** Finds the title of the step, which has the focus after going on or back. */
  static getStep() {
    return cy.get('[data-testid="wizard-step"]');
  }

  static getField(name: TextField) {
    return cy.get(`[data-testid="${name}"]`);
  }

  static enter(name: TextField, value: string) {
    this.getField(name).clear();
    this.getField(name).type(value);
  }

  static getProblem(name: TextField | 'sex' | 'activity' | 'aim' | 'pace') {
    return cy.get(`[data-testid="${name}-problem"]`);
  }

  static chooseSex(sex: Sex) {
    this.choose(`sex-${sex}`);
  }

  static chooseActivity(activity: Activity) {
    this.choose(`activity-${activity}`);
  }

  static chooseAim(aim: Aim) {
    this.choose(`aim-${aim}`);
  }

  static choosePace(percentage: number) {
    this.choose(`pace-${percentage}`);
  }

  static next() {
    cy.get('[data-testid="wizard-next"] button').click();
  }

  static skip() {
    cy.get('[data-testid="wizard-skip"]').click();
  }

  /** Finds the text on why losing weight and gaining muscle are not offered under 18. */
  static getGrowingText() {
    return cy.get('[data-testid="wizard-growing"]');
  }

  /** Finds the text on why losing weight is not offered at a low weight. */
  static getNoLosingText() {
    return cy.get('[data-testid="wizard-no-losing"]');
  }

  static getAim(aim: Aim) {
    return cy.get(`[data-testid="aim-${aim}"]`);
  }

  static getExplanation() {
    return cy.get('[data-testid="wizard-explanation"]');
  }

  static getDisclaimer() {
    return cy.get('[data-testid="wizard-disclaimer"]');
  }

  private static choose(testId: string) {
    cy.get(`[data-testid="${testId}"] label`).click();
  }
}
