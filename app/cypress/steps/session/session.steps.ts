export class SessionSteps {
  /** Creates an email that never signed in, because the database stays between runs. */
  static createEmail() {
    return `user-${Date.now()}@example.com`;
  }

  static startSignIn() {
    cy.get('[data-testid="sign-in"]').click();
  }

  /**
   * Signs in on the page of the fake Google.
   *
   * @param email - The email of the Google account.
   */
  static signInAtGoogle(email: string) {
    cy.get('input[name="email"]').clear();
    cy.get('input[name="email"]').type(email);
    cy.contains('button', 'Sign in').click();
  }

  static cancelAtGoogle() {
    cy.contains('button', 'Cancel').click();
  }

  static signOut() {
    cy.get('[data-testid="sign-out"]').click();
  }

  static getSessionCookie() {
    return cy.getCookie('__Host-session');
  }

  static getSignedInAs() {
    return cy.get('[data-testid="signed-in-as"]');
  }

  static getSignInButton() {
    return cy.get('[data-testid="sign-in"]');
  }

  static getProblem() {
    return cy.get('[data-testid="sign-in-problem"]');
  }
}
