/** The site that `deployed-site.ts` runs. */
export const DEPLOYED_SITE_PORT = 4203;

/**
 * Makes a page see a browser without service workers, except on the site that tests them. Otherwise
 * the pages of all tests could come from its cache.
 *
 * @param win - The window of the page, before it loads.
 */
export function hideServiceWorker(win: Cypress.AUTWindow): void {
  if (win.location.port !== String(DEPLOYED_SITE_PORT)) {
    Reflect.deleteProperty(win.Navigator.prototype, 'serviceWorker');
  }
}
