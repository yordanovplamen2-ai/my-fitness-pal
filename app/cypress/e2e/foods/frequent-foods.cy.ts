import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { MealSteps } from '../../steps/meal/meal.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Frequent foods', () => {
  it('should add my usual foods with one tap each', { viewportWidth: 360 }, () => {
    // Given I am a new user
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    // When I open the search
    TodaySteps.log('breakfast');
    // Then I see a hint
    FoodSearchSteps.getNoFrequentFoods().should('be.visible');
    // When I log one and a half bananas
    FoodSearchSteps.search('banana');
    FoodSearchSteps.getFoods().first().click();
    EntryDialogSteps.enterAmount('1.5');
    EntryDialogSteps.submit();
    EntryDialogSteps.getDialog().should('not.exist');
    FoodSearchSteps.finish();
    TodaySteps.getCard('breakfast').should('contain.text', '158 kcal');
    // Then lunch offers the same amount
    TodaySteps.log('lunch');
    FoodSearchSteps.getFrequentFood('Banana').should('contain.text', '1.5 × medium (177 g)');
    FoodSearchSteps.getMealCalories().should('contain.text', '0 kcal');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I tap it three times and undo the last tap
    FoodSearchSteps.addFrequentFood('Banana');
    FoodSearchSteps.addFrequentFood('Banana');
    FoodSearchSteps.addFrequentFood('Banana');
    FoodSearchSteps.getFrequentFood('Banana').should('contain.text', 'Added: 4.5');
    FoodSearchSteps.getMealCalories().should('contain.text', '474 kcal');
    UndoNoticeSteps.undo();
    // Then two are left
    UndoNoticeSteps.getNotice().should('contain.text', 'Removed from Lunch: Banana');
    FoodSearchSteps.getFrequentFood('Banana').should('contain.text', 'Added: 3');
    FoodSearchSteps.getMealCalories().should('contain.text', '316 kcal');
    // And Today and the meal have them
    FoodSearchSteps.finish();
    TodaySteps.getCard('lunch').should('contain.text', '316 kcal');
    TodaySteps.open('lunch');
    MealSteps.getEntries().should('have.length', 2);
  });
});
