import { ConsentSteps } from '../../steps/consent/consent.steps';
import { GoalsSteps } from '../../steps/goals/goals.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Set goals', () => {
  it('should keep the goals I enter as percentages or in grams', () => {
    // Given I use the app for the first time
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    // When I enter my calories, and macros as percentages that do not add up to 100
    GoalsSteps.open();
    GoalsSteps.switchTo('percentages');
    GoalsSteps.enter('calories', '2000');
    GoalsSteps.enterMacros('30', '40', '20');
    // Then I see the total and can't save
    GoalsSteps.getTotal().should('contain.text', '90%');
    GoalsSteps.getSaveButton().should('be.disabled');
    // When I correct them and save
    GoalsSteps.enter('fat', '30');
    GoalsSteps.save();
    GoalsSteps.getSaved().should('be.visible');
    // Then I find them in grams when I open the app again
    WelcomeSteps.visit();
    GoalsSteps.open();
    GoalsSteps.expectGoals('2,000', '150', '200', '66.7');
    // When I change them in grams
    GoalsSteps.enter('calories', '1800');
    GoalsSteps.enterMacros('112.5', '225', '50');
    GoalsSteps.save();
    GoalsSteps.getSaved().should('be.visible');
    // Then the last change is kept, and switching converts it
    WelcomeSteps.visit();
    GoalsSteps.open();
    GoalsSteps.expectGoals('1,800', '112.5', '225', '50');
    GoalsSteps.switchTo('percentages');
    GoalsSteps.expectGoals('1,800', '25', '50', '25');
    GoalsSteps.switchTo('grams');
    GoalsSteps.expectGoals('1,800', '112.5', '225', '50');
  });
});
