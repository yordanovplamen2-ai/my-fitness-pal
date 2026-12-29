import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { MyFoodsSteps } from '../../steps/foods/my-foods.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { SettingsSteps } from '../../steps/settings/settings.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Share a food', () => {
  it('should let others log and correct it, and outlive my account', { viewportWidth: 360 }, () => {
    const name = `Homemade ${Cypress._.random(1e8, 1e9 - 1)}`;
    const owner = SessionSteps.createEmail();
    // Given I add a food
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(owner);
    ConsentSteps.agree();
    MyFoodsSteps.open();
    MyFoodsSteps.startAdding();
    MyFoodsSteps.enter('name', name);
    MyFoodsSteps.enterNutrients('60', '1', '9', '2');
    // When I share it
    MyFoodsSteps.getShared().should('not.be.checked');
    MyFoodsSteps.toggleShared();
    ApplicationSteps.expectNoSidewaysScrolling();
    MyFoodsSteps.save();
    // Then My foods says so
    MyFoodsSteps.getStatus().should('have.text', `Saved: ${name}`);
    FoodSearchSteps.getFoods().should('contain.text', 'Shared with everyone');
    // When another user searches for it
    SessionSteps.signOut();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(`other-${owner}`);
    ConsentSteps.agree();
    TodaySteps.log('lunch');
    FoodSearchSteps.search(name);
    // Then they see that a user added it, and can log it
    FoodSearchSteps.getFoods().should('have.length', 1).and('contain.text', 'Added by a user');
    FoodSearchSteps.getFoods().click();
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', `Added to Lunch: ${name}, 60 kcal`);
    // When they correct it
    FoodSearchSteps.getFoods().click();
    EntryDialogSteps.correct();
    MyFoodsSteps.getField('calories').should('have.value', '60');
    MyFoodsSteps.enter('calories', '65');
    ApplicationSteps.expectNoSidewaysScrolling();
    MyFoodsSteps.save();
    // Then their copy replaces it in their search
    EntryDialogSteps.getCalories().should('contain.text', '65 kcal');
    EntryDialogSteps.submit();
    FoodSearchSteps.getFoods().should('have.length', 1).and('contain.text', 'Added by you');
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('lunch').should('contain.text', '125 kcal');
    // When the owner deletes their account
    SessionSteps.signOut();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(owner);
    SettingsSteps.open();
    SettingsSteps.startDeletion();
    SettingsSteps.getConfirmation().should('contain.text', 'Foods that you shared');
    SettingsSteps.confirmDeletion();
    SessionSteps.getSignInButton().should('be.visible');
    // Then a new user still finds the food as it was
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(`third-${owner}`);
    ConsentSteps.agree();
    FoodSearchSteps.open();
    FoodSearchSteps.search(name);
    FoodSearchSteps.getFoods()
      .should('have.length', 1)
      .and('contain.text', '60 kcal')
      .and('contain.text', 'Added by a user');
  });
});
