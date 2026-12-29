import { addDays, localDay } from '@calorie-tracker/shared';
import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { ProgressSteps } from '../../steps/progress/progress.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Weight trend', () => {
  it('should show where my weight is heading, on a small phone', { viewportWidth: 360 }, () => {
    // Given I use the app for the first time
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    // When I open Progress
    ApplicationSteps.followInBottomBar('progress');
    // Then there is nothing to see yet
    ProgressSteps.getSummary().should('contain.text', 'There are no weights in this period.');
    ProgressSteps.getChart().should('not.exist');
    // When I log my weight, and correct it
    ProgressSteps.logWeight('84');
    ProgressSteps.logWeight('82,4');
    // Then only the last one counts
    ProgressSteps.getSummary().should('contain.text', '82.4 kg on');
    ProgressSteps.getDots().should('have.length', 1);
    // When I add the weight of two weeks ago
    ProgressSteps.chooseDay(addDays(localDay(new Date()), -14));
    ProgressSteps.logWeight('84');
    // Then I see the change of the trend, which is smaller
    ProgressSteps.getSummary().should('contain.text', '1.2 kg less than the 84 kg on');
    ProgressSteps.getDots().should('have.length', 2);
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I choose a week
    ProgressSteps.choosePeriod('week');
    // Then only today's weight is in it
    ProgressSteps.getDots().should('have.length', 1);
    // When I set a target weight
    ProgressSteps.setTarget('80');
    // Then it is in the chart
    ProgressSteps.getTargetLine().should('exist');
    // And everything is still there when I open the app again
    WelcomeSteps.visit();
    ApplicationSteps.followInBottomBar('progress');
    ProgressSteps.getTargetLine().should('exist');
    ProgressSteps.getWeight().should('have.value', '82.4');
    ProgressSteps.openTable();
    ProgressSteps.getRows().should('have.length', 2);
    ProgressSteps.getRows().first().should('contain.text', '82.4').and('contain.text', '82.8');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I remove today's weight
    ProgressSteps.removeWeight();
    // Then I can bring it back
    ProgressSteps.getRows().should('have.length', 1);
    ProgressSteps.undo();
    ProgressSteps.getRows().should('have.length', 2);
    // When I remove the target weight
    ProgressSteps.removeTarget();
    // Then it is gone from the chart
    ProgressSteps.getTargetLine().should('not.exist');
  });
});
