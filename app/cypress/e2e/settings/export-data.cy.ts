import { ConsentSteps } from '../../steps/consent/consent.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { SettingsSteps } from '../../steps/settings/settings.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Export my data', () => {
  it('should download a file with my data, and ask me to sign in once the session has ended', () => {
    const email = SessionSteps.createEmail();
    // Given I use the app
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(email);
    ConsentSteps.agree();
    // When I export my data in Settings
    SettingsSteps.open();
    SettingsSteps.exportData();
    // Then I have a file with my data
    SettingsSteps.readExport().should((file) => {
      expect(file).to.have.nested.property('account.email', email);
      expect(file).to.have.property('diary').that.deep.equals([]);
    });
    // When my session has ended and I export again
    SessionSteps.endSession();
    SettingsSteps.exportData();
    // Then I am told to sign in
    SessionSteps.getProblem().should('contain.text', 'You were signed out');
    SessionSteps.getSignInButton().should('be.visible');
  });
});
