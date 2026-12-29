import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { DescribeSteps } from '../../steps/describe/describe.steps';
import { ProgressSteps } from '../../steps/progress/progress.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { SettingsSteps } from '../../steps/settings/settings.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { UpdatesSteps } from '../../steps/updates/updates.steps';

// The only tests with the service worker. They run the built app on a site of their own.
describe('Offline and updates', () => {
  beforeEach(() => {
    UpdatesSteps.deployBuiltVersion();
    UpdatesSteps.visitWithServiceWorker();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
  });

  afterEach(() => {
    UpdatesSteps.removeServiceWorker();
    UpdatesSteps.stopSite();
  });

  it('should open offline and say so, and keep nothing of mine on the device', () => {
    // Given I used the app
    ApplicationSteps.followInBottomBar('progress');
    SettingsSteps.open();
    SettingsSteps.exportData();
    SettingsSteps.readExport().should('have.property', 'account');
    // Then the device only has files of the app
    UpdatesSteps.getCachedAddresses().should((paths) => {
      expect(paths.filter((path) => !/^\/[\w-]+\.(js|css|html|ico|svg)$/.test(path))).to.deep.eq(
        [],
      );
    });
    // When the connection is lost and I go on
    UpdatesSteps.stopSite();
    ApplicationSteps.followInBottomBar('today');
    // Then I am told so
    UpdatesSteps.getOffline().should('contain.text', 'You’re offline');
    // And also when I open the app again
    cy.reload();
    UpdatesSteps.getOffline().should('be.visible');
    // When the connection is back, I am back at my diary without doing anything
    UpdatesSteps.startSite();
    UpdatesSteps.getOffline().should('not.exist');
    TodaySteps.getTitle().should('be.visible');
  });

  it('should offer another version, and only refresh when I want to', () => {
    // Given I am writing a description
    DescribeSteps.openDrawer();
    DescribeSteps.open();
    DescribeSteps.getDescription().type('two eggs');
    // When another version is deployed and I return to the app later
    UpdatesSteps.deployNewVersion();
    UpdatesSteps.returnAfterAnHour();
    // Then it is offered, and what I wrote is still there
    UpdatesSteps.getOffer().should('contain.text', 'Another version');
    DescribeSteps.getDescription().should('have.value', 'two eggs');
    // When I say "Later"
    UpdatesSteps.declineOffer();
    UpdatesSteps.getOffer().should('not.exist');
    // Then I still have the old version, with pages whose files are gone from the server
    ApplicationSteps.followInBottomBar('progress');
    ProgressSteps.getTitle().should('be.visible');
    SettingsSteps.open();
    UpdatesSteps.getVersion().should(
      'have.text',
      `local · 24 December 2026 · ${UpdatesSteps.BUILT}`,
    );
    // When I refresh in Settings
    UpdatesSteps.getRefreshInSettings().click();
    // Then I have the new version
    UpdatesSteps.getVersion().should('contain.text', UpdatesSteps.NEW);
    UpdatesSteps.getRefreshInSettings().should('not.exist');
    // When the earlier version is put back as it was, which the service worker still knows
    UpdatesSteps.deployBuiltVersion();
    UpdatesSteps.returnAfterAnHour();
    UpdatesSteps.getOffer().should('be.visible');
    UpdatesSteps.refresh();
    // Then I get it in the same way
    UpdatesSteps.getVersion().should('contain.text', UpdatesSteps.BUILT);
  });

  it('should keep no files anymore when we switch off the service worker', () => {
    // When the service worker is switched off with a deploy and I open the app
    UpdatesSteps.switchOffServiceWorker();
    cy.reload();
    // Then its files are gone from the device
    UpdatesSteps.expectNothingCached();
    // And the app still works, without keeping them again
    cy.reload();
    TodaySteps.getTitle().should('be.visible');
    UpdatesSteps.expectNothingCached();
  });
});
