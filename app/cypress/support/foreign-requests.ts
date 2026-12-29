/** Everything but our own site. The fake Google is there, too. */
const FOREIGN_HOST = /^(?!localhost$)/;

let foreignRequests: string[] = [];

/** Notes every request to another host, and keeps it from getting there. */
export function watchForeignRequests(): void {
  foreignRequests = [];
  cy.intercept({ hostname: FOREIGN_HOST }, (request) => {
    foreignRequests.push(`${request.method} ${request.url}`);
    request.destroy();
  });
}

/** Fails when the app asked another host for something, such as a tracker. */
export function expectNoForeignRequests(): void {
  cy.wrap(null, { log: false }).should(() => {
    expect(foreignRequests, 'requests to other hosts').to.deep.eq([]);
  });
}
