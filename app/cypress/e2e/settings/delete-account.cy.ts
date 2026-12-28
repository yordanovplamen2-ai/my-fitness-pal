import { ConsentSteps } from '../../steps/consent/consent.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { SettingsSteps } from '../../steps/settings/settings.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Delete account', () => {
  it('should remove my account and let me start again', () => {
    const email = SessionSteps.createEmail();
    // Given I use the app
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(email);
    ConsentSteps.agree();
    // When I start to delete my account in Settings
    SettingsSteps.open();
    SettingsSteps.getTitle().should('be.visible');
    SettingsSteps.startDeletion();
    // Then I am told that it is permanent, and what is removed
    SettingsSteps.getConfirmation()
      .should('be.visible')
      .and('contain.text', 'permanent')
      .and('contain.text', email);
    // When I cancel
    SettingsSteps.cancelDeletion();
    // Then I am still signed in
    SettingsSteps.getConfirmation().should('not.exist');
    SessionSteps.getSessionCookie().should('exist');
    // When I confirm
    SettingsSteps.startDeletion();
    SettingsSteps.confirmDeletion();
    // Then I am signed out
    SessionSteps.getSignInButton().should('be.visible');
    SessionSteps.getSessionCookie().should('not.exist');
    // When I sign in again with the same Google account
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(email);
    // Then I have a new account, which is asked for consent
    ConsentSteps.getPage().should('be.visible');
  });
});
