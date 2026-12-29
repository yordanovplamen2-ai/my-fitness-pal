import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { DescribeSteps } from '../../steps/describe/describe.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Describe it', () => {
  it('should log the foods in a description once I confirm them', { viewportWidth: 360 }, () => {
    // Given I am signed in
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    // When I open "Describe it" with "+"
    DescribeSteps.openDrawer();
    DescribeSteps.getHint().should('contain.text', 'microphone on your keyboard');
    DescribeSteps.open();
    // And I describe what I ate
    DescribeSteps.chooseMeal('Lunch');
    DescribeSteps.describe('200g Mac and Cheese with two bananas, qwxz');
    // Then I see each food with its amount and calories
    DescribeSteps.getParts().should('have.length', 3);
    DescribeSteps.getPart('200g Mac and Cheese').should('contain.text', 'Macaroni and cheese');
    DescribeSteps.getPart('two bananas').should('contain.text', '210 kcal');
    DescribeSteps.getPart('qwxz').should('contain.text', 'No match');
    ApplicationSteps.expectNoSidewaysScrolling();
    // When I correct an amount and choose a food
    DescribeSteps.enterAmount('two bananas', '1');
    DescribeSteps.getPart('two bananas').should('contain.text', '105 kcal');
    DescribeSteps.chooseFood('Mac and Cheese', 'White rice');
    DescribeSteps.getPart('Mac and Cheese').should('contain.text', '260 kcal');
    DescribeSteps.getTotal().should('contain.text', '365 kcal');
    // Then my diary has nothing yet, and when I confirm it has the foods with a match
    DescribeSteps.add();
    UndoNoticeSteps.getNotice().should('contain.text', 'Foods added to Lunch: 2, 365 kcal');
    DescribeSteps.getParts().should('have.length', 1).and('contain.text', 'qwxz');
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('lunch').should('contain.text', '365 kcal');
  });

  it('should understand a description in Bulgarian', { viewportWidth: 360 }, () => {
    // Given I am signed in on a device in Bulgarian
    ApplicationSteps.setDeviceLanguage('bg-BG');
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    DescribeSteps.openDrawer();
    DescribeSteps.getHint().should('contain.text', 'микрофона на клавиатурата');
    DescribeSteps.open();
    // When I describe what I ate
    DescribeSteps.chooseMeal('Обяд');
    DescribeSteps.describe('200 грама баница със сирене и два банана');
    // Then I see each food with its Bulgarian name, amount and calories
    DescribeSteps.getParts().should('have.length', 2);
    DescribeSteps.getPart('200 грама баница').should('contain.text', 'Баница със сирене');
    DescribeSteps.getPart('два банана').should('contain.text', '210 ккал');
    ApplicationSteps.expectNoSidewaysScrolling();
  });

  it('should remove what I added when I undo it', () => {
    // Given I added two foods at once
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    DescribeSteps.openDrawer();
    DescribeSteps.open();
    DescribeSteps.chooseMeal('Dinner');
    DescribeSteps.describe('a banana and an egg');
    DescribeSteps.getParts().should('have.length', 2);
    DescribeSteps.add();
    DescribeSteps.getDescription().should('have.value', '');
    // When I undo it
    UndoNoticeSteps.undo();
    // Then none of them is in my diary
    UndoNoticeSteps.getNotice().should('contain.text', 'Foods removed from Dinner: 2');
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('dinner').should('contain.text', '0 kcal');
  });
});
