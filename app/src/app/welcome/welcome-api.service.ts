import { inject, Injectable } from '@angular/core';
import type { WelcomeResponse } from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

/**
 * Reads the welcome text from the API.
 */
@Injectable({ providedIn: 'root' })
export class WelcomeApiService {
  private readonly client = inject(RestClient);

  /**
   * Loads the welcome text.
   *
   * @returns The text.
   */
  async getText(): Promise<string> {
    return (await this.client.get<WelcomeResponse>('welcome')).text;
  }
}
