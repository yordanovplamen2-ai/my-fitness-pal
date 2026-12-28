import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { GoalsSteps } from '../../steps/goals/goals.steps';
import { NotReadySteps } from '../../steps/not-ready/not-ready.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Today', () => {
  it('should show my goals and meals on a small phone', { viewportWidth: 360 }, () => {
    // Given I use the app for the first time
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    // Then I am asked to set my goals
    TodaySteps.getTitle().should('be.visible');
    TodaySteps.getSetGoals().should('be.visible');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I set them
    TodaySteps.getSetGoals().click();
    GoalsSteps.enter('calories', '2000');
    GoalsSteps.enterMacros('150', '200', '66.7');
    GoalsSteps.save();
    GoalsSteps.getSaved().should('be.visible');
    // And I go back to Today
    ApplicationSteps.followInBottomBar('today');
    // Then I see what is left, and my empty meals
    TodaySteps.getCard('calories')
      .should('contain.text', '0 of 2,000 kcal eaten')
      .and('contain.text', '2,000 kcal left');
    TodaySteps.getCard('fat').should('contain.text', '0 of 66.7 g');
    TodaySteps.getCard('snacks').should('contain.text', '0 kcal');
    TodaySteps.getSetGoals().should('not.exist');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I want to log food
    TodaySteps.log('breakfast');
    // Then I can search for it
    FoodSearchSteps.getTitle().should('be.visible');
    FoodSearchSteps.getChosenMeal().should('have.text', 'Adding to Breakfast');
    // But there is no progress to see yet
    ApplicationSteps.followInBottomBar('progress');
    NotReadySteps.getTitle().should('have.text', 'Progress');
  });
});
