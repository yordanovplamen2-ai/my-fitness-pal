/** Everything but our own site. The fake Google is there, too. */
const FOREIGN_HOST = /^(?!localhost$)/;

/**
 * The spelling dictionary that Electron downloads for itself, from one of many servers of Google.
 * Cypress has no way to stop that.
 */
const DICTIONARY =
  /^GET https:\/\/[a-z\d-]+\.gvt1\.com\/edgedl\/chrome\/dict\/en-us-10-1\.bdic(\?|$)/;

let foreignRequests: string[] = [];

/**
 * Tells whether the browser sent a request for itself, and not the app.
 *
 * @param request - The method and the address.
 * @returns Whether it is the download of the spelling dictionary.
 */
export function isDictionaryDownload(request: string): boolean {
  return DICTIONARY.test(request);
}

/** Notes every request of the app to another host, and keeps all of them from getting there. */
export function watchForeignRequests(): void {
  foreignRequests = [];
  cy.intercept({ hostname: FOREIGN_HOST }, (request) => {
    const sent = `${request.method} ${request.url}`;
    if (!isDictionaryDownload(sent)) {
      foreignRequests.push(sent);
    }
    request.destroy();
  });
}

/** Fails when the app asked another host for something, such as a tracker. */
export function expectNoForeignRequests(): void {
  cy.wrap(null, { log: false }).should(() => {
    expect(foreignRequests, 'requests to other hosts').to.deep.eq([]);
  });
}
