import { PrivacySteps } from '../../steps/privacy/privacy.steps';
import { UpdatesSteps } from '../../steps/updates/updates.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Files of the app', () => {
  it('should say so when a page is gone from the server after a deploy', () => {
    // Given the app is open
    WelcomeSteps.visit();
    WelcomeSteps.getText().should('be.visible');
    // When I open a page whose files are gone
    UpdatesSteps.loseFiles();
    PrivacySteps.followLink();
    // Then I can refresh the app
    UpdatesSteps.getMissingPart().should('contain.text', 'could not be loaded');
    UpdatesSteps.refresh();
  });

  it('should never be held back by the browser when they decide about the version', () => {
    for (const path of ['/', '/ngsw-worker.js', '/ngsw.json', '/manifest.webmanifest']) {
      UpdatesSteps.request(path)
        .its('headers')
        .should('have.property', 'cache-control', 'public, max-age=0, must-revalidate');
    }
  });
});
