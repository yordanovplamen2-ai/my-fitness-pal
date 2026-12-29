import { ApplicationSteps } from '../application.steps';

type Field = 'name' | 'calories' | 'protein' | 'carbs' | 'fat' | 'sugar';

export class MyFoodsSteps {
  static open() {
    ApplicationSteps.chooseInMenu('my-foods-link');
  }

  static getTitle() {
    return cy.get('[data-testid="my-foods-title"]');
  }

  static getStatus() {
    return cy.get('[data-testid="my-foods-status"]');
  }

  static startAdding() {
    cy.get('[data-testid="add-my-food"]').click();
  }

  static getForm() {
    return cy.get('[data-testid="food-form"]');
  }

  static getField(name: Field) {
    return cy.get(`[data-testid="food-${name}"]`);
  }

  static enter(name: Field, value: string) {
    this.getField(name).clear();
    this.getField(name).type(value);
  }

  static enterNutrients(calories: string, protein: string, carbs: string, fat: string) {
    this.enter('calories', calories);
    this.enter('protein', protein);
    this.enter('carbs', carbs);
    this.enter('fat', fat);
  }

  static addServing(name: string, grams: string) {
    cy.get('[data-testid="add-serving"]').click();
    cy.get('[data-testid="serving-row"]').last().find('input').first().type(name);
    cy.get('[data-testid="serving-row"]').last().find('input').last().type(grams);
  }

  static toggleShared() {
    cy.get('[data-testid="food-shared"] label').click();
  }

  static getShared() {
    return cy.get('[data-testid="food-shared"] input');
  }

  static getMacrosProblem() {
    return cy.get('[data-testid="macros-problem"]');
  }

  static getCaloriesWarning() {
    return cy.get('[data-testid="calories-warning"]');
  }

  static save() {
    cy.get('[data-testid="food-save"] button').click();
  }

  static delete() {
    cy.get('[data-testid="delete-food"] button').click();
    cy.get('[data-testid="delete-food-confirm"] button').click();
  }
}
