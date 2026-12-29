import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { PrivacySteps } from '../../steps/privacy/privacy.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { SettingsSteps } from '../../steps/settings/settings.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Privacy', () => {
  it('should be readable before I sign in, before I agree and after that', () => {
    // When I follow the link next to the sign-in
    WelcomeSteps.visit();
    PrivacySteps.followLink();
    // Then I can read the page, from its start
    PrivacySteps.getTitle().should('be.visible').and('have.text', 'Privacy');
    // When I go back and sign in for the first time
    PrivacySteps.goBack();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    // And I open the page while I fill in the consent step
    ConsentSteps.chooseAtLeast14();
    ConsentSteps.tickAgree();
    PrivacySteps.followLink();
    PrivacySteps.getTitle().should('be.visible');
    ConsentSteps.getPage().should('not.exist');
    // Then what I chose is still there when I go back, and I can continue
    PrivacySteps.goBack();
    ConsentSteps.getInputs().filter(':checked').should('have.length', 2);
    ConsentSteps.submit();
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getTitle().should('be.visible');
    // And the menu has the page, which leads back to where I was
    SettingsSteps.open();
    ApplicationSteps.chooseInMenu('privacy-link');
    PrivacySteps.getTitle().should('be.visible');
    PrivacySteps.goBack();
    SettingsSteps.getTitle().should('be.visible');
  });

  it('should open at its own address in Bulgarian', { viewportWidth: 360 }, () => {
    // Given a device in Bulgarian
    ApplicationSteps.setDeviceLanguage('bg-BG');
    // When I open the address of the page
    PrivacySteps.visit();
    // Then it is in Bulgarian
    PrivacySteps.getTitle().should('have.text', 'Поверителност');
    PrivacySteps.getPage().should('contain.text', 'Храни, които споделяш');
    ApplicationSteps.expectNoSidewaysScrolling();
    // And Back leads to the first page
    PrivacySteps.goBack();
    WelcomeSteps.getText().should('be.visible');
  });
});
