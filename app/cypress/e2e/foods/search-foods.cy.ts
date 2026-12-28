import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Search foods', () => {
  it('should find foods with their calories on a small phone', { viewportWidth: 360 }, () => {
    // Given I use the app for the first time
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    // When I search for a food
    FoodSearchSteps.open();
    FoodSearchSteps.search('bananas');
    // Then I see it first, with a serving and its calories
    FoodSearchSteps.getFoods()
      .first()
      .should('contain.text', 'Banana')
      .and('contain.text', 'medium (118 g)')
      .and('contain.text', '105 kcal');
    FoodSearchSteps.getSource().should('contain.text', 'FoodData Central');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I make a typo
    FoodSearchSteps.search('brocoli');
    // Then I still find the food
    FoodSearchSteps.getFoods().first().should('contain.text', 'Broccoli');
    // When I search for something that is not a food
    FoodSearchSteps.search('qwxz');
    // Then I see that there is none
    FoodSearchSteps.getNoFoods().should('contain.text', 'No food matches "qwxz"');
    FoodSearchSteps.getFoods().should('not.exist');
  });
});
