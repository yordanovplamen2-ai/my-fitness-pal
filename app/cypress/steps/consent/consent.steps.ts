export class ConsentSteps {
  static getPage() {
    return cy.get('[data-testid="consent"]');
  }

  static getText() {
    return this.getPage().find('[data-testid="consent-text"]');
  }

  static getInputs() {
    return this.getPage().find('input');
  }

  static getSubmitButton() {
    return this.getPage().find('[data-testid="consent-submit"] button');
  }

  static chooseAtLeast14() {
    this.getPage().find('[data-testid="at-least-14"] label').click();
  }

  static chooseUnder14() {
    this.getPage().find('[data-testid="under-14"] label').click();
  }

  static tickAgree() {
    this.getPage().find('[data-testid="agree"] label').click();
  }

  static submit() {
    this.getSubmitButton().click();
  }

  static agree() {
    this.chooseAtLeast14();
    this.tickAgree();
    this.submit();
  }
}
