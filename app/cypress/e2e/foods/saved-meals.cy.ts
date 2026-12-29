import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { MyFoodsSteps } from '../../steps/foods/my-foods.steps';
import { SavedMealsSteps } from '../../steps/foods/saved-meals.steps';
import { MealSteps } from '../../steps/meal/meal.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Saved meals', () => {
  it('should let me save foods together and log them at once', { viewportWidth: 360 }, () => {
    // Given I create a saved meal under My foods
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    MyFoodsSteps.open();
    SavedMealsSteps.startAdding();
    SavedMealsSteps.enterName('Fruit bowl');
    SavedMealsSteps.addFood('banana');
    SavedMealsSteps.addFood('apple');
    SavedMealsSteps.enterAmount('Banana', '2');
    SavedMealsSteps.getFoods().should('have.length', 2);
    ApplicationSteps.expectNoSidewaysScrolling();
    SavedMealsSteps.save();
    MyFoodsSteps.getStatus().should('have.text', 'Saved: Fruit bowl');
    SavedMealsSteps.getSavedMeals().should('have.length', 1).and('contain.text', 'Banana, Apple');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I log it with one tap, before typing and after
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.log('breakfast');
    FoodSearchSteps.addFrequentFood('Fruit bowl');
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Breakfast: Fruit bowl');
    FoodSearchSteps.search('bowls');
    FoodSearchSteps.addFrequentFood('Fruit bowl');
    FoodSearchSteps.getFrequentFood('Fruit bowl').should('contain.text', 'Added: 2');
    ApplicationSteps.expectNoSidewaysScrolling();
    UndoNoticeSteps.undo();
    FoodSearchSteps.getFrequentFood('Fruit bowl').should('contain.text', 'Added: 1');
    FoodSearchSteps.finish();
    // Then the meal has one entry, and I can change its portions
    TodaySteps.open('breakfast');
    MealSteps.getEntries().should('have.length', 1).and('contain.text', '1 × portion');
    MealSteps.change('Fruit bowl');
    EntryDialogSteps.enterAmount('0.5');
    EntryDialogSteps.submit();
    MealSteps.getEntries().should('contain.text', '0.5 × portion');
    // When I create another one from this meal
    SavedMealsSteps.startFromMeal();
    // Then it has the foods in half of the portion
    SavedMealsSteps.getFoods().should('have.length', 2).first().should('contain.text', 'Banana');
    SavedMealsSteps.getFoods().first().find('input').should('have.value', '1');
    SavedMealsSteps.enterName('Small bowl');
    SavedMealsSteps.save();
    SavedMealsSteps.getSavedMeals().should('have.length', 2);
    // When I delete the first one
    SavedMealsSteps.getSavedMeals().contains('Fruit bowl').click();
    SavedMealsSteps.delete();
    // Then it is gone, but not from my diary
    MyFoodsSteps.getStatus().should('have.text', 'Deleted: Fruit bowl');
    SavedMealsSteps.getSavedMeals().should('have.length', 1);
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.open('breakfast');
    MealSteps.getEntries().should('contain.text', 'Fruit bowl');
  });

  it('should let me cook several portions and log what I ate', { viewportWidth: 360 }, () => {
    // Given I save a dish for 4 portions with its cooked weight
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    MyFoodsSteps.open();
    SavedMealsSteps.startAdding();
    SavedMealsSteps.enterName('Compote');
    SavedMealsSteps.addFood('banana');
    SavedMealsSteps.addFood('apple');
    SavedMealsSteps.enterAmount('Banana', '8');
    SavedMealsSteps.getPortions().should('not.exist');
    SavedMealsSteps.toggleSeveralPortions();
    SavedMealsSteps.enterPortions('4');
    SavedMealsSteps.enterCookedWeight('1000');
    SavedMealsSteps.getPortion().should('contain.text', '250 g cooked');
    ApplicationSteps.expectNoSidewaysScrolling();
    SavedMealsSteps.save();
    SavedMealsSteps.getSavedMeals().should('contain.text', '1 of 4 portions: Banana, Apple');
    // When I log one portion with one tap, and weigh the next one
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.log('lunch');
    FoodSearchSteps.addFrequentFood('Compote');
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Lunch: Compote');
    FoodSearchSteps.chooseOtherAmount('Compote');
    EntryDialogSteps.chooseUnit('grams');
    EntryDialogSteps.enterAmount('125');
    EntryDialogSteps.submit();
    FoodSearchSteps.getFrequentFood('Compote').should('contain.text', 'Added: 375 g');
    ApplicationSteps.expectNoSidewaysScrolling();
    FoodSearchSteps.finish();
    TodaySteps.open('lunch');
    MealSteps.getEntries().should('have.length', 2);
    MealSteps.getEntries().first().should('contain.text', '1 × portion');
    MealSteps.getEntries().last().should('contain.text', '125 g');
    // When I change the foods of the first one
    MealSteps.change('Compote');
    EntryDialogSteps.changeFoods();
    SavedMealsSteps.getFoods().should('have.length', 2);
    SavedMealsSteps.enterAmount('Banana', '1');
    ApplicationSteps.expectNoSidewaysScrolling();
    SavedMealsSteps.saveLogged();
    // Then only that one changes
    UndoNoticeSteps.getNotice().should('contain.text', 'Changed: Compote');
    MealSteps.change('Compote');
    EntryDialogSteps.changeFoods();
    SavedMealsSteps.getFoods().first().find('input').should('have.value', '1');
    MyFoodsSteps.open();
    SavedMealsSteps.getSavedMeals().contains('Compote').click();
    SavedMealsSteps.getFoods().first().find('input').should('have.value', '8');
  });
});
