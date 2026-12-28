import { NotFoundSteps } from '../../steps/not-found/not-found.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Page not found', () => {
  it('should lead from an unknown address to the first page', () => {
    // When I open an unknown address
    NotFoundSteps.visit();
    // Then I see that there is no such page
    NotFoundSteps.getTitle().should('be.visible').and('have.text', 'Page not found');
    // When I follow the link
    NotFoundSteps.followLink();
    // Then I see the first page
    WelcomeSteps.getText().should('be.visible');
  });
});
