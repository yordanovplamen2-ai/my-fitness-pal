import { addDays, localDay } from '@calorie-tracker/shared';
import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { DaysSteps } from '../../steps/days/days.steps';
import { CopyDialogSteps } from '../../steps/diary/copy-dialog.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Copy a meal or day', () => {
  it('should let me copy to another date and undo it', { viewportWidth: 360 }, () => {
    // Given I logged a banana for breakfast
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    TodaySteps.log('breakfast');
    FoodSearchSteps.search('banana');
    FoodSearchSteps.getFoods().first().click();
    EntryDialogSteps.submit();
    ApplicationSteps.followInBottomBar('today');
    // When I copy breakfast to dinner of the same day
    TodaySteps.open('breakfast');
    CopyDialogSteps.openForMeal();
    CopyDialogSteps.getDate().type(localDay(new Date()));
    CopyDialogSteps.chooseMeal('dinner');
    ApplicationSteps.expectNoSidewaysScrolling();
    CopyDialogSteps.submit();
    // Then it counts for both
    UndoNoticeSteps.getNotice().should('contain.text', 'Copied to Dinner');
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('breakfast').should('contain.text', '105 kcal');
    TodaySteps.getCard('dinner').should('contain.text', '105 kcal');
    // When I copy the whole day to the same weekday next week, twice
    const nextWeek = addDays(localDay(new Date()), 7);
    for (let count = 0; count < 2; count++) {
      CopyDialogSteps.openForDay();
      CopyDialogSteps.getDate().type(nextWeek);
      CopyDialogSteps.submit();
      UndoNoticeSteps.getNotice().should('contain.text', 'Copied to');
    }
    DaysSteps.openWeekAfter();
    // Then the second copy added to the first
    TodaySteps.getCard('breakfast').should('contain.text', '210 kcal');
    TodaySteps.getCard('dinner').should('contain.text', '210 kcal');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I undo it
    UndoNoticeSteps.undo();
    // Then only the first copy is left
    UndoNoticeSteps.getNotice().should('contain.text', 'Copy removed from');
    TodaySteps.getCard('breakfast').should('contain.text', '105 kcal');
    TodaySteps.getCard('dinner').should('contain.text', '105 kcal');
  });
});
