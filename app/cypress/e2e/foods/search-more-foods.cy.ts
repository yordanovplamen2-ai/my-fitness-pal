import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Search more foods', () => {
  it('should save a food that I log for the next search', { viewportWidth: 360 }, () => {
    // Given I search for a food that the app does not have
    const name = `novelty ${Cypress._.random(1e8, 1e9 - 1)}`;
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    FoodSearchSteps.open();
    FoodSearchSteps.search(name);
    FoodSearchSteps.getNoFoods().should('contain.text', name);
    // When I search more foods
    FoodSearchSteps.searchMore();
    // Then I see it
    FoodSearchSteps.getFoods()
      .should('have.length', 1)
      .and('contain.text', 'cup (150 g)')
      .and('contain.text', '93 kcal');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I log it
    FoodSearchSteps.getFoods().click();
    EntryDialogSteps.chooseMeal('lunch');
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', '93 kcal');
    // Then the next search finds it
    FoodSearchSteps.search('banana');
    FoodSearchSteps.getFoods().should('contain.text', 'Banana');
    FoodSearchSteps.search(name);
    FoodSearchSteps.getFoods().should('have.length', 1).and('contain.text', 'Novelty');
    FoodSearchSteps.getNoFoods().should('not.exist');
    // When the larger database is down
    FoodSearchSteps.search('usda down');
    FoodSearchSteps.searchMore();
    // Then I see that, and can go on
    FoodSearchSteps.getMoreFoodsError().should('contain.text', 'Could not search');
    FoodSearchSteps.search('banana');
    FoodSearchSteps.getFoods().should('contain.text', 'Banana');
  });
});
