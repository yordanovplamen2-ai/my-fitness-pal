import { NotOpenSteps } from '../../steps/not-open/not-open.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Not open yet', () => {
  it('should be the only page of the live site', () => {
    // When I open the live site
    NotOpenSteps.visit();
    // Then I see that it is not open yet
    NotOpenSteps.getTitle().should('be.visible').and('have.text', 'Not open yet');
    // And no other address opens
    NotOpenSteps.visit('/unknown');
    NotOpenSteps.getTitle().should('be.visible');
    // And the API refuses requests
    NotOpenSteps.requestWelcome().its('status').should('eq', 403);
  });

  it('should not appear on the test site', () => {
    // When I open the test site
    WelcomeSteps.visit();
    // Then I see the first page
    WelcomeSteps.getText().should('be.visible');
    NotOpenSteps.getPage().should('not.exist');
  });
});
