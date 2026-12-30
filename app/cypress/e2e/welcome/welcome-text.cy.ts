import { ApplicationSteps } from '../../steps/application.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Welcome', () => {
  it('should say what the app is for', () => {
    // When I open the app
    WelcomeSteps.visit();
    // Then I see what it is for
    WelcomeSteps.getText()
      .should('be.visible')
      .and('have.text', 'Track your calories and macros for free');
    // And the app's name comes from the English texts
    ApplicationSteps.getHeader().should('have.text', 'Calorie tracker');
    cy.title().should('eq', 'Calorie tracker');
  });

  it('should offer to install the app once', () => {
    // When I open the app on a phone
    WelcomeSteps.visitOnPhone();
    WelcomeSteps.getText().should('be.visible');
    WelcomeSteps.getInstallDialog().should('not.exist');
    // And the browser says that it can install it
    WelcomeSteps.allowInstalling();
    // Then a dialog offers it
    WelcomeSteps.getInstallDialog().should('be.visible').and('contain.text', 'web app (PWA)');
    // And its first button has the focus
    WelcomeSteps.getInstallButton().should('have.focus');
    // When I decline
    WelcomeSteps.declineInstalling();
    WelcomeSteps.getInstallDialog().should('not.exist');
    // And I open the app again
    WelcomeSteps.visitOnPhone();
    WelcomeSteps.getText().should('be.visible');
    WelcomeSteps.allowInstalling();
    // Then it does not offer it anymore
    WelcomeSteps.getInstallDialog().should('not.exist');
  });

  it('should not interrupt somebody who already uses the app', () => {
    // Given I have opened the app on a phone and tapped something
    WelcomeSteps.visitOnPhone();
    WelcomeSteps.getText().should('be.visible').click();
    // When the browser says that it can install it
    WelcomeSteps.allowInstalling();
    // Then nothing opens
    WelcomeSteps.getInstallDialog().should('not.exist');
    // When I open the app again
    WelcomeSteps.visitOnPhone();
    WelcomeSteps.getText().should('be.visible');
    WelcomeSteps.allowInstalling();
    // Then the dialog offers it
    WelcomeSteps.getInstallDialog().should('be.visible');
  });
});
