import { ConsentSteps } from '../../steps/consent/consent.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { SettingsSteps } from '../../steps/settings/settings.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Sign in with Google', () => {
  it('should keep me signed in until I sign out', () => {
    const email = SessionSteps.createEmail();
    // Given I am a visitor
    WelcomeSteps.visit();
    // When I sign in with Google
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(email);
    // And I agree to my data being stored
    ConsentSteps.agree();
    // Then I land on Today
    TodaySteps.getTitle().should('be.visible');
    // And I see in Settings that I am signed in
    SettingsSteps.open();
    SettingsSteps.getEmail().should('contain.text', `Signed in as ${email}`);
    // And closing the browser does not end it, because the cookie has an expiry date
    SessionSteps.getSessionCookie().should('have.property', 'expiry');
    // When I open the app again
    WelcomeSteps.visit();
    // Then I am still signed in
    TodaySteps.getTitle().should('be.visible');
    // When I sign out
    SessionSteps.signOut();
    // Then I can sign in again
    SessionSteps.getSignInButton().should('be.visible');
    // And I am still signed out when I open the app again
    WelcomeSteps.visit();
    SessionSteps.getSignInButton().should('be.visible');
  });

  it('should say that I cancelled', () => {
    // Given I started to sign in
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    // When I cancel at Google
    SessionSteps.cancelAtGoogle();
    // Then I see that the sign-in was cancelled
    SessionSteps.getProblem().should('be.visible').and('have.text', 'Sign-in was cancelled.');
    // And I can try again
    SessionSteps.getSignInButton().should('be.visible');
  });
});
