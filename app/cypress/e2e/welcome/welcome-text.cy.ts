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
});
