import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, resource, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import type { ConsentRequest, SaveSettingsRequest, SessionResponse } from '@calorie-tracker/shared';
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

  /** The ID of the signed-in user. A page can stay open while another user signs in. */
  readonly userId = computed(() => (this.user.hasValue() ? this.user.value()?.userId : undefined));

  /** Whether {@link restartIfEnded} is checking again who is signed in. */
  readonly restarting = signal(false);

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
   * Restarts when a request failed because the session or the account has ended meanwhile, or
   * another user has signed in.
   *
   * @param error - The error of the request.
   * @returns Whether the request can be sent again. It is `false` when the API does not answer.
   */
  async restartIfEnded(error: unknown): Promise<boolean> {
    if (!(error instanceof HttpErrorResponse && [401, 403, 409].includes(error.status))) {
      return true;
    }
    this.restarting.set(true);
    try {
      await this.restart();
      return true;
    } catch {
      return false;
    } finally {
      this.restarting.set(false);
    }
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
   * Turns the preselection of the meal on or off.
   *
   * @param user - The user who was asked.
   * @param preselectMeal - Whether "+" selects the meal that fits the time of day.
   * @throws HttpErrorResponse when it was not stored, or another user has signed in.
   */
  async savePreselectMeal(user: SessionResponse, preselectMeal: boolean): Promise<void> {
    const body: SaveSettingsRequest = { userId: user.userId, preselectMeal };
    try {
      await this.client.put('settings', body);
    } catch (error) {
      // The answer can be lost after the setting was stored.
      const stored = await this.loadUser().catch(() => null);
      if (stored?.userId !== user.userId || stored.preselectMeal !== preselectMeal) {
        throw error;
      }
    }
    // The user can have signed out meanwhile.
    this.user.update((current) =>
      current?.userId === user.userId ? { ...current, preselectMeal } : current,
    );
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
