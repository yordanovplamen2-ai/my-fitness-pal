import { ApplicationSteps } from '../../steps/application.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Welcome', () => {
  it('should show the text stored in the database', () => {
    // When I open the app
    WelcomeSteps.visit();
    // Then I see the text that the migrations put in the database
    WelcomeSteps.getText().should('be.visible').and('have.text', 'Hello from the database.');
    // And the app's name comes from the English texts
    ApplicationSteps.getHeader().should('have.text', 'Calorie tracker');
    cy.title().should('eq', 'Calorie tracker');
  });
});
