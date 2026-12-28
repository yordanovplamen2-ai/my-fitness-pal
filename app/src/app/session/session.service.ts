import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, resource } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import type { ConsentRequest, SessionResponse } from '@calorie-tracker/shared';
import { filter, firstValueFrom } from 'rxjs';
import { RestClient } from '../core/rest-client';

/**
 * Knows who is signed in.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly client = inject(RestClient);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);

  /** The signed-in user, or `null` when nobody is. */
  readonly user = resource({ loader: () => this.loadUser() });

  private readonly loaded = toObservable(this.user.isLoading).pipe(filter((loading) => !loading));

  /**
   * Waits until it is known who is signed in.
   *
   * @returns Whether a user is signed in who has not given consent.
   */
  async isConsentMissing(): Promise<boolean> {
    return (await this.waitForUser())?.consented === false;
  }

  /**
   * Waits until it is known who is signed in.
   *
   * @returns Whether a user is signed in. It is `false` when the API does not answer.
   */
  async isSignedIn(): Promise<boolean> {
    return (await this.waitForUser()) !== null;
  }

  /**
   * Checks again who is signed in, opens their first page and moves the focus to it.
   *
   * @throws HttpErrorResponse when the request fails.
   */
  async restart(): Promise<void> {
    this.user.set(await this.loadUser());
    // Reloads, because every kind of user has another page at the same address.
    await this.router.navigateByUrl('/', { onSameUrlNavigation: 'reload' });
    this.document.querySelector('main')?.focus();
  }

  /**
   * Agrees to health data being stored, and confirms an age of at least 14.
   *
   * @param user - The user who was asked.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async giveConsent(user: SessionResponse): Promise<void> {
    const body: ConsentRequest = { userId: user.userId, storeHealthData: true, atLeast14: true };
    await this.client.post('consent', body);
    this.user.set({ ...user, consented: true });
  }

  /**
   * Removes the account, and with it the session.
   *
   * @param user - The user who was asked.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async removeAccount(user: SessionResponse): Promise<void> {
    await this.client.delete(`account?userId=${user.userId}`);
    this.user.set(null);
  }

  /**
   * Ends the session.
   *
   * @throws HttpErrorResponse when the request fails. The user is still signed in then.
   */
  async signOut(): Promise<void> {
    await this.client.delete('session');
    this.user.set(null);
  }

  /** Waits for the signed-in user. It is `null` when nobody is, or when the API does not answer. */
  private async waitForUser(): Promise<SessionResponse | null> {
    await firstValueFrom(this.loaded);
    return this.user.hasValue() ? this.user.value() : null;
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
