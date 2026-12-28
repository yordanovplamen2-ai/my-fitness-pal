export class UndoNoticeSteps {
  static getNotice() {
    return cy.get('[data-testid="notice"]');
  }

  static undo() {
    cy.get('[data-testid="undo"] button').click();
  }
}
