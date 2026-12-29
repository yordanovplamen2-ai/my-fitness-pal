import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { GoalWizardSteps } from '../../steps/goals/goal-wizard.steps';
import { GoalsSteps } from '../../steps/goals/goals.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Goal wizard', { viewportWidth: 360 }, () => {
  beforeEach(() => {
    // Given I use the app for the first time
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agreeAndStartWizard();
    GoalWizardSteps.getStep().should('contain.text', 'Step 1 of 3');
  });

  it('should calculate goals that I can change, and start with my answers again', () => {
    // When I go on without answers
    GoalWizardSteps.next();
    // Then I see what is missing
    GoalWizardSteps.getProblem('age').should('be.visible');
    GoalWizardSteps.getProblem('sex').should('be.visible');
    GoalWizardSteps.getField('age').should('be.focused');
    // When I answer the questions
    GoalWizardSteps.enter('age', '30');
    GoalWizardSteps.chooseSex('male');
    GoalWizardSteps.next();
    GoalWizardSteps.getStep().should('contain.text', 'Step 2 of 3').and('be.focused');
    ApplicationSteps.expectNoSidewaysScrolling();
    GoalWizardSteps.enter('height', '180');
    GoalWizardSteps.enter('wizard-weight', '80,0');
    GoalWizardSteps.chooseActivity('moderate');
    GoalWizardSteps.next();
    GoalWizardSteps.getStep().should('contain.text', 'Step 3 of 3').and('be.focused');
    // And go back with the browser and on again
    cy.go('back');
    GoalWizardSteps.getStep().should('contain.text', 'Step 2 of 3').and('be.focused');
    GoalWizardSteps.getField('height').should('have.value', '180');
    GoalWizardSteps.next();
    GoalWizardSteps.chooseAim('lose');
    GoalWizardSteps.choosePace(20);
    GoalWizardSteps.next();
    // Then I see the goals and how they came about
    GoalWizardSteps.getExplanation().should('contain.text', '2,759').and('contain.text', '20%');
    GoalWizardSteps.getDisclaimer().should('contain.text', 'not medical advice');
    GoalsSteps.expectGoals('2,207', '144', '242.2', '73.6');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I change them and save
    GoalsSteps.enter('calories', '2300');
    GoalsSteps.save();
    // Then they are on Today
    TodaySteps.getCard('calories').should('contain.text', '2,300');
    // When I run the wizard again from Goals
    GoalsSteps.open();
    GoalsSteps.openWizard();
    // Then it has my answers
    GoalWizardSteps.getField('age').should('have.value', '30');
    GoalWizardSteps.next();
    GoalWizardSteps.getField('wizard-weight').should('have.value', '80');
  });

  it('should lead to goals by hand when I skip it, and not open again', () => {
    // When I skip the wizard
    GoalWizardSteps.skip();
    // Then I can enter goals by hand
    GoalsSteps.getField('calories').should('be.visible');
    // And the app opens with Today
    WelcomeSteps.visit();
    TodaySteps.getTitle().should('be.visible');
    TodaySteps.getSetGoals().should('be.visible');
  });

  it('should not offer losing weight when the weight is low for the height', () => {
    // When I enter a weight below the limit
    GoalWizardSteps.enter('age', '30');
    GoalWizardSteps.chooseSex('male');
    GoalWizardSteps.next();
    GoalWizardSteps.enter('height', '200');
    GoalWizardSteps.enter('wizard-weight', '73.9');
    GoalWizardSteps.chooseActivity('moderate');
    GoalWizardSteps.next();
    // Then I see why losing weight is not offered
    GoalWizardSteps.getNoLosingText().should('be.visible');
    GoalWizardSteps.getAim('lose').should('not.exist');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I maintain my weight and save
    GoalWizardSteps.chooseAim('maintain');
    GoalWizardSteps.next();
    GoalsSteps.save();
    // Then the goals are on Today
    TodaySteps.getCard('calories').should('contain.text', '2,858');
  });

  it('should calculate maintenance calories at 16, and allow goals by hand', () => {
    // When I say that I am 16
    GoalWizardSteps.enter('age', '16');
    GoalWizardSteps.chooseSex('female');
    GoalWizardSteps.next();
    // Then I see why losing weight and gaining muscle are not offered
    GoalWizardSteps.getStep().should('contain.text', 'Step 2 of 2').and('be.focused');
    GoalWizardSteps.getGrowingText().should('be.visible');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I answer the other questions
    GoalWizardSteps.enter('height', '161.6');
    GoalWizardSteps.enter('wizard-weight', '88');
    GoalWizardSteps.chooseActivity('teenLowActive');
    GoalWizardSteps.next();
    // Then I see maintenance calories
    GoalWizardSteps.getExplanation().should('contain.text', '2,726');
    GoalWizardSteps.getDisclaimer().should('contain.text', 'not medical advice');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I save them
    GoalsSteps.save();
    // Then they are on Today
    TodaySteps.getCard('calories').should('contain.text', '2,726');
    // When I enter goals by hand
    GoalsSteps.open();
    GoalsSteps.enter('calories', '2500');
    GoalsSteps.save();
    GoalsSteps.getSaved().should('be.visible');
    // Then they replace the calculated ones
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('calories').should('contain.text', '2,500');
  });
});
