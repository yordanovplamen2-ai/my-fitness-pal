import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, resource } from '@angular/core';
import type { SessionResponse } from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

/**
 * Knows who is signed in.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly client = inject(RestClient);

  /** The signed-in user, or `null` when nobody is. */
  readonly user = resource({ loader: () => this.loadUser() });

  /**
   * Ends the session.
   *
   * @throws HttpErrorResponse when the request fails. The user is still signed in then.
   */
  async signOut(): Promise<void> {
    await this.client.delete('session');
    this.user.set(null);
  }

  private async loadUser(): Promise<SessionResponse | null> {
    try {
      return await this.client.get<SessionResponse>('session');
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        return null;
      }
      throw error;
    }
  }
}
