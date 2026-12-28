import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { MyFoodsSteps } from '../../steps/foods/my-foods.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('My foods', () => {
  it('should let me add a missing food, log it and manage it', { viewportWidth: 360 }, () => {
    // Given I log lunch, and search for a food that the app does not have
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    TodaySteps.log('lunch');
    FoodSearchSteps.search('Lyutenitsa');
    // When I add it
    FoodSearchSteps.addMissingFood();
    // Then its name is filled in
    MyFoodsSteps.getField('name').should('have.value', 'Lyutenitsa');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I go back in the browser and open it again
    cy.go('back');
    FoodSearchSteps.getNoFoods().should('contain.text', 'Lyutenitsa');
    FoodSearchSteps.addMissingFood();
    // When the macros are more than 100 g
    MyFoodsSteps.enterNutrients('615', '1,5', '99', '2');
    MyFoodsSteps.enter('sugar', '7');
    // Then I can't save it
    MyFoodsSteps.getMacrosProblem().should('contain.text', '100 g');
    MyFoodsSteps.save();
    MyFoodsSteps.getForm().should('be.visible');
    // When the calories don't match the macros
    MyFoodsSteps.enter('carbs', '9');
    MyFoodsSteps.addServing('spoon', '20');
    ApplicationSteps.expectNoSidewaysScrolling();
    MyFoodsSteps.getCaloriesWarning().should('contain.text', '60 kcal');
    // Then I can save it, and log it to lunch
    MyFoodsSteps.save();
    EntryDialogSteps.getCalories().should('contain.text', '123 kcal');
    EntryDialogSteps.getMeal('lunch').should('be.checked');
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Lunch: Lyutenitsa, 123 kcal');
    // And my search finds it, also with a typo
    FoodSearchSteps.search('lyutenica');
    FoodSearchSteps.getFoods().should('have.length', 1).and('contain.text', 'Lyutenitsa');
    // When I correct it under My foods
    MyFoodsSteps.open();
    FoodSearchSteps.getFoods().should('have.length', 1).click();
    ApplicationSteps.expectNoSidewaysScrolling();
    MyFoodsSteps.enter('calories', '61,5');
    MyFoodsSteps.getCaloriesWarning().should('not.exist');
    MyFoodsSteps.save();
    // Then it has the new calories, and my diary the old ones
    MyFoodsSteps.getStatus().should('have.text', 'Saved: Lyutenitsa');
    FoodSearchSteps.getFoods().should('contain.text', '12 kcal');
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('lunch').should('contain.text', '123 kcal');
    // When I delete it
    MyFoodsSteps.open();
    FoodSearchSteps.getFoods().click();
    MyFoodsSteps.delete();
    // Then it is gone, but not from my diary
    MyFoodsSteps.getStatus().should('have.text', 'Deleted: Lyutenitsa');
    FoodSearchSteps.getFoods().should('not.exist');
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('lunch').should('contain.text', '123 kcal');
  });

  it('should keep my foods from other users', () => {
    // Given I added a food
    const name = `Homemade ${Cypress._.random(1e8, 1e9 - 1)}`;
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    MyFoodsSteps.open();
    MyFoodsSteps.startAdding();
    MyFoodsSteps.enter('name', name);
    MyFoodsSteps.enterNutrients('60', '1', '9', '2');
    MyFoodsSteps.save();
    MyFoodsSteps.getStatus().should('have.text', `Saved: ${name}`);
    // When another user signs in
    SessionSteps.signOut();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(`other-${SessionSteps.createEmail()}`);
    ConsentSteps.agree();
    // Then they neither see nor find it
    MyFoodsSteps.open();
    MyFoodsSteps.getTitle().should('contain.text', 'My foods');
    cy.contains('You have not added any foods yet.').should('be.visible');
    FoodSearchSteps.open();
    FoodSearchSteps.search(name);
    FoodSearchSteps.getNoFoods().should('contain.text', name);
  });
});
