import { inject } from '@angular/core';
import type { CanMatchFn } from '@angular/router';
import { SessionService } from '../session/session.service';

/**
 * Matches while the signed-in user has not given consent.
 *
 * When the API does not answer, the normal pages load and show their own errors.
 *
 * @returns Whether consent is missing.
 */
export const consentMissingGuard: CanMatchFn = () => inject(SessionService).isConsentMissing();
