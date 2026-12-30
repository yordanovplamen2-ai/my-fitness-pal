export class WelcomeSteps {
  static visit() {
    cy.visit('/');
  }

  /** Opens the app like Chrome on a phone, which says later that it can install it. */
  static visitOnPhone() {
    cy.viewport(360, 640);
    cy.visit('/', {
      onBeforeLoad: (win) => {
        const matchMedia = win.matchMedia.bind(win);
        win.matchMedia = (media) =>
          media === '(pointer: coarse)' ? ({ matches: true } as MediaQueryList) : matchMedia(media);
      },
    });
  }

  static allowInstalling() {
    cy.window().then((win) => win.dispatchEvent(new win.Event('beforeinstallprompt')));
  }

  static getInstallDialog() {
    return cy.get('[data-testid="install-dialog"]');
  }

  static getInstallButton() {
    return cy.get('[data-testid="install-now"] button');
  }

  static declineInstalling() {
    cy.get('[data-testid="not-now"] button').click();
  }

  static getPage() {
    return cy.get('[data-testid="welcome"]');
  }

  static getText() {
    return this.getPage().find('[data-testid="welcome-text"]');
  }
}
