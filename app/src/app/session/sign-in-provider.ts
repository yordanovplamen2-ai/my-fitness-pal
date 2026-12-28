import { Injectable } from '@angular/core';

/**
 * Starts a sign-in with Google. A native wrapper can replace it.
 */
@Injectable({ providedIn: 'root', useFactory: () => new WebSignInProvider() })
export abstract class SignInProvider {
  /**
   * Leaves the app for Google's sign-in page, which returns to the first page.
   */
  abstract start(): void;
}

class WebSignInProvider extends SignInProvider {
  start(): void {
    window.location.assign('/api/auth/google');
  }
}
