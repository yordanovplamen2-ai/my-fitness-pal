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

  it('should offer to install the app, until the user declines', () => {
    // When I open the app on a phone
    WelcomeSteps.visitOnPhone();
    WelcomeSteps.getText().should('be.visible');
    WelcomeSteps.getInstallCard().should('not.exist');
    // And the browser says that it can install it
    WelcomeSteps.allowInstalling();
    // Then the app offers it
    WelcomeSteps.getInstallCard().should('be.visible').and('contain.text', 'Install the app');
    // When I decline
    WelcomeSteps.declineInstalling();
    WelcomeSteps.getInstallCard().should('not.exist');
    // And I open the app again
    WelcomeSteps.visitOnPhone();
    WelcomeSteps.getText().should('be.visible');
    WelcomeSteps.allowInstalling();
    // Then it does not offer it anymore
    WelcomeSteps.getInstallCard().should('not.exist');
  });
});
