import { BUILT_COMMIT } from '../../support/built-commit';
import { DEPLOYED_SITE_PORT } from '../../support/service-worker';

const SITE = `http://localhost:${DEPLOYED_SITE_PORT}`;
const NEW_COMMIT = 'bbbb000000000000000000000000000000000000';

/** Steps on a site with a service worker, which can be deployed and stopped. */
export class UpdatesSteps {
  static readonly BUILT = BUILT_COMMIT.slice(0, 7);
  static readonly NEW = NEW_COMMIT.slice(0, 7);

  static deployBuiltVersion() {
    cy.task('deploySite', BUILT_COMMIT);
  }

  static deployNewVersion() {
    cy.task('deploySite', NEW_COMMIT);
  }

  static stopSite() {
    cy.task('stopSite');
  }

  static startSite() {
    cy.task('startSite');
  }

  static switchOffServiceWorker() {
    cy.task('switchOffServiceWorker');
  }

  /** Opens the site and waits until its service worker has all files and answers. */
  static visitWithServiceWorker() {
    cy.visit(SITE);
    this.getCachedAddresses().should('include', '/index.html');
    cy.reload();
    cy.window().should((win) => {
      expect(win.navigator.serviceWorker.controller?.state).to.eq('activated');
    });
  }

  /** Finds the paths of everything that the service worker keeps, once it has all files. */
  static getCachedAddresses() {
    return this.readCache((paths) => paths.includes('/index.html'));
  }

  static expectNothingCached() {
    this.readCache((paths) => paths.length === 0).should('deep.eq', []);
  }

  /** Reads what is kept apart from the service worker's own notes, until it is as wanted or 15 s pass. */
  private static readCache(isWanted: (paths: string[]) => boolean) {
    return cy.window().then({ timeout: 20_000 }, async ({ caches }) => {
      for (let attempt = 0; ; attempt++) {
        const paths: string[] = [];
        for (const name of (await caches.keys()).filter((key) => !key.includes(':db:'))) {
          const requests = await (await caches.open(name)).keys();
          paths.push(...requests.map(({ url }) => new URL(url).pathname));
        }
        if (isWanted(paths) || attempt === 30) {
          return paths;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    });
  }

  /** Forgets the service worker, which Cypress does not do between tests. */
  static removeServiceWorker() {
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Storage.clearDataForOrigin',
        params: { origin: SITE, storageTypes: 'service_workers,cache_storage' },
      }),
    );
  }

  /** Lets an hour pass in which the app was in the background. */
  static returnAfterAnHour() {
    cy.window().then((win) => {
      const later = win.Date.now() + 60 * 60 * 1000;
      cy.clock().invoke('restore');
      cy.clock(later, ['Date']);
    });
    cy.document().trigger('visibilitychange');
  }

  static getOffline() {
    // The app looks every 10 seconds whether the connection is back.
    return cy.get('[data-testid="offline"]', { timeout: 25_000 });
  }

  static getOffer() {
    return cy.get('[data-testid="new-version"]', { timeout: 15_000 });
  }

  static getMissingPart() {
    return cy.get('[data-testid="part-missing"]');
  }

  static refresh() {
    cy.get('[data-testid="refresh"]').click();
  }

  static declineOffer() {
    cy.get('[data-testid="later"]').click();
  }

  static getVersion() {
    return cy.get('[data-testid="version"]');
  }

  static getRefreshInSettings() {
    return cy.get('[data-testid="version-refresh"]');
  }

  /** Makes the pages that load from now on be gone from the server, as after a deploy. */
  static loseFiles() {
    cy.intercept('/chunk-*.js', {
      headers: { 'Content-Type': 'text/html' },
      body: '<html></html>',
    });
  }

  static request(path: string) {
    return cy.request(path);
  }
}
