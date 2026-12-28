import { ConsentSteps } from '../../steps/consent/consent.steps';
import { NotFoundSteps } from '../../steps/not-found/not-found.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Consent and age', () => {
  let email: string;

  beforeEach(() => {
    // Given I sign in for the first time
    email = SessionSteps.createEmail();
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(email);
  });

  it('should be asked once, before anything else', () => {
    // Then I see what is stored and why, with nothing chosen in advance
    ConsentSteps.getText().should('contain.text', 'weight').and('contain.text', 'only');
    ConsentSteps.getInputs().should('have.length', 3).and('not.be.checked');
    ConsentSteps.getSubmitButton().should('be.disabled');
    // And no other address skips the step
    NotFoundSteps.visit();
    ConsentSteps.getPage().should('be.visible');
    NotFoundSteps.getTitle().should('not.exist');
    // When I agree
    WelcomeSteps.visit();
    ConsentSteps.agree();
    // Then I can use the app
    TodaySteps.getTitle().should('be.visible');
    // When I sign out and in again
    SessionSteps.signOut();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(email);
    // Then I am not asked again
    TodaySteps.getTitle().should('be.visible');
    ConsentSteps.getPage().should('not.exist');
  });

  it('should let me sign out instead', () => {
    // When I sign out
    ConsentSteps.getPage().should('be.visible');
    SessionSteps.signOut();
    // Then I see the first page
    SessionSteps.getSignInButton().should('be.visible');
    ConsentSteps.getPage().should('not.exist');
  });

  it('should remove my account when I am under 14', () => {
    // When I say that I am under 14
    ConsentSteps.chooseUnder14();
    ConsentSteps.submit();
    // Then I am told that I can't sign up
    SessionSteps.getProblem()
      .should('be.visible')
      .and(
        'have.text',
        "You can't sign up, because you have to be at least 14. Your account was removed.",
      );
    // And I am signed out
    SessionSteps.getSignInButton().should('be.visible');
    SessionSteps.getSessionCookie().should('not.exist');
  });
});
