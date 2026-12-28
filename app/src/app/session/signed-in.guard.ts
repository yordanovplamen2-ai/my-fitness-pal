import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { SessionService } from './session.service';

/**
 * Opens a page only for a signed-in user. Everybody else gets the first page, where they can sign in.
 *
 * @returns Whether a user is signed in, or the address of the first page.
 */
export const signedInGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await inject(SessionService).isSignedIn()) || router.parseUrl('/');
};
