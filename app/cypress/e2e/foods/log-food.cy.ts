import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { GoalsSteps } from '../../steps/goals/goals.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Log a food', () => {
  it("should count in today's totals until I undo it", { viewportWidth: 360 }, () => {
    // Given I have goals
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    GoalsSteps.open();
    GoalsSteps.enter('calories', '500');
    GoalsSteps.enterMacros('30', '50', '20');
    GoalsSteps.save();
    GoalsSteps.getSaved().should('be.visible');
    // When I search for a food with "+"
    FoodSearchSteps.open();
    FoodSearchSteps.search('banana');
    FoodSearchSteps.getFoods().first().click();
    // Then I have to choose a meal
    EntryDialogSteps.getCalories().should('contain.text', '105 kcal');
    EntryDialogSteps.getSubmitButton().should('be.disabled');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I add part of a serving, with a decimal comma
    EntryDialogSteps.chooseMeal('breakfast');
    EntryDialogSteps.enterAmount('1,5');
    EntryDialogSteps.getCalories().should('contain.text', '158 kcal');
    EntryDialogSteps.submit();
    // Then I see that it was added
    EntryDialogSteps.getDialog().should('not.exist');
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Breakfast: Banana, 158 kcal');
    // And Today counts it
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('breakfast').should('contain.text', '158 kcal');
    TodaySteps.getCard('calories')
      .should('contain.text', '158 of 500 kcal eaten')
      .and('contain.text', '342 kcal left');
    TodaySteps.getCard('protein').should('contain.text', '1.9 of 30 g');
    // When I log grams from a meal, but change the meal
    TodaySteps.log('lunch');
    FoodSearchSteps.getChosenMeal().should('have.text', 'Adding to Lunch');
    FoodSearchSteps.search('banana');
    FoodSearchSteps.getFoods().first().click();
    EntryDialogSteps.chooseUnit('grams');
    EntryDialogSteps.enterAmount('553');
    EntryDialogSteps.getCalories().should('contain.text', '492 kcal');
    EntryDialogSteps.chooseMeal('dinner');
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Dinner: Banana, 492 kcal');
    // Then Today says neutrally that I am over my goal
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('lunch').should('contain.text', '0 kcal');
    TodaySteps.getCard('dinner').should('contain.text', '492 kcal');
    TodaySteps.getCard('calories').should('contain.text', '150 kcal over');
    // When I add another food and undo it
    TodaySteps.log('snacks');
    FoodSearchSteps.search('apple');
    FoodSearchSteps.getFoods().first().click();
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Snacks');
    UndoNoticeSteps.undo();
    UndoNoticeSteps.getNotice().should('contain.text', 'Removed from Snacks');
    // Then only the others are left
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('snacks').should('contain.text', '0 kcal');
    TodaySteps.getCard('calories').should('contain.text', '650 of 500 kcal eaten');
  });
});
