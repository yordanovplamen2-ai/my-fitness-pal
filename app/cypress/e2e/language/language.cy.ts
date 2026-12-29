import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { FoodSearchSteps } from '../../steps/foods/food-search.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { SettingsSteps } from '../../steps/settings/settings.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Language', () => {
  it('should follow the language of the device on a first visit', () => {
    // Given a device in Bulgarian
    ApplicationSteps.setDeviceLanguage('bg-BG');
    // When I open the app
    WelcomeSteps.visit();
    // Then it is in Bulgarian, before I sign in and at the consent
    ApplicationSteps.expectLanguage('bg');
    WelcomeSteps.getText().should('contain.text', 'калориите');
    cy.title().should('eq', 'Калориен дневник');
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.getText().should('contain.text', 'Това са данни за здравето ти.');
    ApplicationSteps.expectNoSidewaysScrolling();
  });

  it('should be English on a device in a language that the app does not have', () => {
    // Given a device in German
    ApplicationSteps.setDeviceLanguage('de-DE');
    // When I open the app
    WelcomeSteps.visit();
    // Then it is in English
    ApplicationSteps.expectLanguage('en');
    WelcomeSteps.getText().should('contain.text', 'calories');
  });

  it('should keep the language that I choose', () => {
    // Given I use the app on a device in English
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    // When I choose Bulgarian
    SettingsSteps.open();
    SettingsSteps.chooseLanguage('bg');
    // Then the page is in Bulgarian at once
    SettingsSteps.getTitle().should('have.text', 'Настройки');
    ApplicationSteps.expectLanguage('bg');
    // And it still is after a reload
    cy.reload();
    SettingsSteps.getTitle().should('have.text', 'Настройки');
    // And I find foods by their Bulgarian names
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.log('breakfast');
    FoodSearchSteps.search('бананите');
    FoodSearchSteps.getFoods().first().should('contain.text', 'Банан').click();
    // And numbers are written and read the Bulgarian way
    EntryDialogSteps.enterAmount('1,5');
    EntryDialogSteps.submit();
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('breakfast').should('contain.text', 'Закуска').and('contain.text', 'ккал');
    TodaySteps.getCard('carbs').invoke('text').should('match', /\d,\d/);
    // When I sign out
    ApplicationSteps.chooseInMenu('sign-out');
    // Then the app is in the language of the device again
    SessionSteps.getSignInButton().should('be.visible');
    ApplicationSteps.expectLanguage('en');
  });
});
