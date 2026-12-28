import type { Meal } from '@calorie-tracker/shared';
import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { MealSteps } from '../../steps/meal/meal.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

function log(meal: Meal, query: string) {
  TodaySteps.log(meal);
  FoodSearchSteps.search(query);
  FoodSearchSteps.getFoods().first().click();
  EntryDialogSteps.submit();
  UndoNoticeSteps.getNotice().should('contain.text', 'Added to');
  ApplicationSteps.followInBottomBar('today');
}

describe('Open a meal', () => {
  it('should let me change and remove what I logged', { viewportWidth: 360 }, () => {
    // Given I logged two foods for breakfast
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    log('breakfast', 'banana');
    log('breakfast', 'apple');
    TodaySteps.openBreakdown();
    TodaySteps.getCard('fibre').should('be.visible').and('contain.text', ' g');
    // When I open breakfast
    TodaySteps.open('breakfast');
    // Then I see them in the order I logged them
    MealSteps.getTitle().should('have.text', 'Breakfast');
    MealSteps.getEntries().should('have.length', 2);
    MealSteps.getEntries().first().should('contain.text', 'Banana').and('contain.text', '105 kcal');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I remove the first one
    MealSteps.remove('Banana');
    // Then I can undo it, and it is back in its place
    UndoNoticeSteps.getNotice().should('contain.text', 'Removed from Breakfast: Banana');
    MealSteps.getEntries().should('have.length', 1);
    UndoNoticeSteps.undo();
    UndoNoticeSteps.getNotice().should('contain.text', 'Back in Breakfast: Banana');
    MealSteps.getEntries().should('have.length', 2).first().should('contain.text', 'Banana');
    // When I remove the other one and change the amount of the first
    MealSteps.remove('Apple');
    MealSteps.getEntries().should('have.length', 1);
    MealSteps.change('Banana');
    EntryDialogSteps.enterAmount('2');
    EntryDialogSteps.getCalories().should('contain.text', '210 kcal');
    EntryDialogSteps.submit();
    // Then the total changes
    MealSteps.getTotal().should('contain.text', '210 kcal');
    // When I move it to another meal
    MealSteps.change('Banana');
    EntryDialogSteps.chooseMeal('lunch');
    EntryDialogSteps.submit();
    // Then breakfast is empty, and Today counts it for lunch
    UndoNoticeSteps.getNotice().should('contain.text', 'Moved to Lunch: Banana');
    MealSteps.getNoEntries().should('be.visible');
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('breakfast').should('contain.text', '0 kcal');
    TodaySteps.getCard('lunch').should('contain.text', '210 kcal');
    TodaySteps.getCard('calories').should('contain.text', '210 kcal eaten');
  });
});
