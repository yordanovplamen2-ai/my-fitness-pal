import { addDays, localDay } from '@calorie-tracker/shared';
import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { GoalWizardSteps } from '../../steps/goals/goal-wizard.steps';
import { GoalsSteps } from '../../steps/goals/goals.steps';
import { ProgressSteps } from '../../steps/progress/progress.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Offer to recalculate goals', { viewportWidth: 360 }, () => {
  beforeEach(() => {
    // Given I calculated my goals with 84 kg
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agreeAndStartWizard();
    GoalWizardSteps.enter('age', '30');
    GoalWizardSteps.chooseSex('male');
    GoalWizardSteps.next();
    GoalWizardSteps.enter('height', '180');
    GoalWizardSteps.enter('wizard-weight', '84');
    GoalWizardSteps.chooseActivity('moderate');
    GoalWizardSteps.next();
    GoalWizardSteps.chooseAim('lose');
    GoalWizardSteps.choosePace(20);
    GoalWizardSteps.next();
    GoalsSteps.save();
    TodaySteps.getCard('calories').should('contain.text', '2,257');
    // And I weighed as much two weeks ago
    ApplicationSteps.followInBottomBar('progress');
    ProgressSteps.chooseDay(addDays(localDay(new Date()), -14));
    ProgressSteps.logWeight('84');
    ProgressSteps.getOffer().should('not.exist');
    // When I weigh less now
    ProgressSteps.chooseDay(localDay(new Date()));
    ProgressSteps.logWeight('80');
  });

  it('should change my goals only when I agree', () => {
    // Then I see the goals for the trend next to mine
    ProgressSteps.getOffer()
      .should('contain.text', 'calculated with 84 kg')
      .and('contain.text', '81 kg');
    ProgressSteps.getOfferRow('Calories')
      .should('contain.text', '2,257')
      .and('contain.text', '2,220');
    ProgressSteps.getOfferRow('Protein')
      .should('contain.text', '151.2')
      .and('contain.text', '145.8');
    ApplicationSteps.expectNoSidewaysScrolling();
    // And Today still has mine
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('calories').should('contain.text', '2,257');
    // When I use the new goals
    ApplicationSteps.followInBottomBar('progress');
    ProgressSteps.acceptOffer();
    // Then Today has them, and the offer is gone
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('calories').should('contain.text', '2,220');
    ApplicationSteps.followInBottomBar('progress');
    ProgressSteps.getWeight().should('be.visible');
    ProgressSteps.getOffer().should('not.exist');
  });

  it('should not come back after I dismissed it, until I weigh another 3 kg less', () => {
    // When I keep my goals
    ProgressSteps.dismissOffer();
    // Then the offer is gone, also when I open the app again
    WelcomeSteps.visit();
    TodaySteps.getCard('calories').should('contain.text', '2,257');
    ApplicationSteps.followInBottomBar('progress');
    ProgressSteps.getWeight().should('be.visible');
    ProgressSteps.getOffer().should('not.exist');
    // When the trend moves another 3 kg
    ProgressSteps.logWeight('76');
    // Then there is an offer again
    ProgressSteps.getOffer()
      .should('contain.text', 'calculated with 84 kg')
      .and('contain.text', '78 kg');
  });
});
