import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { SettingsSteps } from '../../steps/settings/settings.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Preselect the meal', () => {
  it('should follow the time until I turn it off', { viewportWidth: 360 }, () => {
    const email = SessionSteps.createEmail();
    // Given it is morning
    ApplicationSteps.setHour(8);
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(email);
    ConsentSteps.agree();
    // When I log a food with "+"
    FoodSearchSteps.open();
    // Then breakfast is selected
    FoodSearchSteps.getChosenMeal().should('have.text', 'Adding to Breakfast');
    FoodSearchSteps.search('banana');
    FoodSearchSteps.getFoods().first().click();
    EntryDialogSteps.getMeal('breakfast').should('be.checked');
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Breakfast');
    // When I use the Log button of dinner
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.log('dinner');
    // Then dinner is selected
    FoodSearchSteps.getChosenMeal().should('have.text', 'Adding to Dinner');
    // When I open the search again with "+" at noon
    ApplicationSteps.setHour(12);
    FoodSearchSteps.open();
    // Then lunch is selected
    FoodSearchSteps.getChosenMeal().should('have.text', 'Adding to Lunch');
    // When I turn it off and sign in again
    SettingsSteps.open();
    SettingsSteps.getPreselectMeal().should('be.checked');
    ApplicationSteps.expectNoSidewaysScrolling();
    SettingsSteps.togglePreselectMeal();
    SettingsSteps.getPreselectMeal().should('not.be.checked');
    SessionSteps.signOut();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(email);
    TodaySteps.getTitle().should('be.visible');
    SettingsSteps.open();
    // Then it is still off
    SettingsSteps.getPreselectMeal().should('not.be.checked');
    // And I choose the meal before adding
    FoodSearchSteps.open();
    FoodSearchSteps.search('banana');
    FoodSearchSteps.getFoods().first().click();
    FoodSearchSteps.getChosenMeal().should('not.exist');
    EntryDialogSteps.getSubmitButton().should('be.disabled');
    EntryDialogSteps.chooseMeal('dinner');
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Dinner');
  });
});
