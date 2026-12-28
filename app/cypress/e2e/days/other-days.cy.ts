import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { DaysSteps } from '../../steps/days/days.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { MealSteps } from '../../steps/meal/meal.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Other days', () => {
  it('should let me log to the past and the future', { viewportWidth: 360 }, () => {
    // Given I look at last week
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    DaysSteps.getDays().should('have.length', 7);
    DaysSteps.getSelected().should('have.length', 1).and('have.class', 'today');
    ApplicationSteps.expectNoSidewaysScrolling();
    DaysSteps.openWeekBefore();
    DaysSteps.getSelected().should('not.have.class', 'today');
    TodaySteps.getTitle().should('not.contain.text', 'Today');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I log a food from its breakfast
    TodaySteps.log('breakfast');
    FoodSearchSteps.search('banana');
    FoodSearchSteps.getFoods().first().click();
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Breakfast: Banana');
    DaysSteps.openShownDay();
    // Then it counts on that day, also after reloading
    TodaySteps.getCard('breakfast').should('contain.text', '105 kcal');
    cy.reload();
    TodaySteps.getCard('breakfast').should('contain.text', '105 kcal');
    TodaySteps.open('breakfast');
    MealSteps.getEntries().should('have.length', 1);
    // When I go back in the browser, and from there to today
    cy.go('back');
    TodaySteps.getCard('breakfast').should('contain.text', '105 kcal');
    DaysSteps.getBackToToday().click();
    // Then nothing was logged today
    TodaySteps.getTitle().should('contain.text', 'Today').and('be.focused');
    TodaySteps.getCard('breakfast').should('contain.text', ' 0 kcal');
    // When I plan next week with "+"
    DaysSteps.openWeekAfter();
    DaysSteps.getBackToToday().should('be.visible');
    FoodSearchSteps.open();
    FoodSearchSteps.search('apple');
    FoodSearchSteps.getFoods().first().click();
    EntryDialogSteps.chooseMeal('dinner');
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', 'Added to Dinner');
    DaysSteps.openShownDay();
    // Then it counts only there
    TodaySteps.getCard('dinner').should('not.contain.text', ' 0 kcal').and('contain.text', 'kcal');
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getTitle().should('contain.text', 'Today');
    TodaySteps.getCard('dinner').should('contain.text', ' 0 kcal');
  });
});
