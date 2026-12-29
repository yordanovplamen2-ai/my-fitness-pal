import { ApplicationSteps } from '../application.steps';

type Field = 'calories' | 'protein' | 'carbs' | 'fat';

export class GoalsSteps {
  static open() {
    ApplicationSteps.chooseInMenu('goals-link');
  }

  static openWizard() {
    cy.get('[data-testid="calculate-goals"]').click();
  }

  static getField(name: Field) {
    return cy.get(`[data-testid="goal-${name}"] input`);
  }

  static enter(name: Field, value: string) {
    this.getField(name).clear();
    this.getField(name).type(value);
  }

  static enterMacros(protein: string, carbs: string, fat: string) {
    this.enter('protein', protein);
    this.enter('carbs', carbs);
    this.enter('fat', fat);
  }

  static expectGoals(calories: string, protein: string, carbs: string, fat: string) {
    this.getField('calories').should('have.value', calories);
    this.getField('protein').should('have.value', protein);
    this.getField('carbs').should('have.value', carbs);
    this.getField('fat').should('have.value', fat);
  }

  static switchTo(unit: 'grams' | 'percentages') {
    cy.get(`[data-testid="unit-${unit}"] label`).click();
  }

  static getTotal() {
    return cy.get('[data-testid="macros-total"]');
  }

  static getSaveButton() {
    return cy.get('[data-testid="goals-save"] button');
  }

  static save() {
    this.getSaveButton().click();
  }

  static getSaved() {
    return cy.get('[data-testid="goals-saved"]');
  }
}
