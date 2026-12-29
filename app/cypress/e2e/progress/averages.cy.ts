import { addDays, localDay } from '@calorie-tracker/shared';
import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { GoalsSteps } from '../../steps/goals/goals.steps';
import { ProgressSteps } from '../../steps/progress/progress.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Averages', () => {
  it('should show what I ate on average, on a small phone', { viewportWidth: 360 }, () => {
    const logBananaOn = (day: string) => {
      cy.visit(`/?day=${day}`);
      TodaySteps.log('breakfast');
      FoodSearchSteps.search('banana');
      FoodSearchSteps.getFoods().first().click();
      EntryDialogSteps.submit();
      UndoNoticeSteps.getNotice().should('contain.text', 'Added to Breakfast: Banana');
    };
    const today = localDay(new Date());

    // Given I use the app for the first time
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    // When I open Progress
    ApplicationSteps.followInBottomBar('progress');
    // Then there is nothing to average, and no chart
    ProgressSteps.getAveragesBasis().should('contain.text', 'no entries before today');
    ProgressSteps.getCalorieBars().should('not.exist');
    // When I log food today, on one of the last days and some weeks ago, and set goals
    logBananaOn(today);
    logBananaOn(addDays(today, -2));
    logBananaOn(addDays(today, -40));
    GoalsSteps.open();
    GoalsSteps.enter('calories', '2000');
    GoalsSteps.enterMacros('100', '250', '65');
    GoalsSteps.save();
    GoalsSteps.getSaved().should('be.visible');
    ApplicationSteps.followInBottomBar('progress');
    // Then a month has one day that counts, without the goals that start today
    ProgressSteps.getAveragesBasis().should('contain.text', 'Based on 1 day with entries.');
    ProgressSteps.getAverages().should('contain.text', '105 kcal').and('not.contain.text', '2,000');
    ProgressSteps.getCalorieBars().should('have.length', 1);
    ProgressSteps.getTodayBar().should('have.length', 1);
    ProgressSteps.getGoalLine().should('have.length', 1);
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I choose 3 months
    ProgressSteps.choosePeriod('threeMonths');
    // Then there are weekly averages, without today
    ProgressSteps.getAveragesBasis().should('contain.text', 'Based on 2 days with entries.');
    ProgressSteps.getCalorieBars().should('have.length', 2);
    ProgressSteps.getTodayBar().should('not.exist');
    // And the table has the same values
    ProgressSteps.openCalorieTable();
    ProgressSteps.getCalorieRows().filter(':contains("105")').should('have.length', 2);
    ApplicationSteps.expectNoSidewaysScrolling();
  });
});
