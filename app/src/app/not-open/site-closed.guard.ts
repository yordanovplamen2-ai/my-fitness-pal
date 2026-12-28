import { inject } from '@angular/core';
import type { CanMatchFn } from '@angular/router';
import { SiteApiService } from '../core/site-api.service';

/**
 * Matches while the site is closed.
 *
 * When the API does not answer, the normal pages load and show their own errors.
 *
 * @returns Whether the site is closed.
 */
export const siteClosedGuard: CanMatchFn = async () => {
  try {
    return !(await inject(SiteApiService).getSite()).open;
  } catch {
    return false;
  }
};
