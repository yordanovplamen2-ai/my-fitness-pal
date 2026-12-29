import { inject, Injectable } from '@angular/core';
import type { SiteResponse } from '@calorie-tracker/shared';
import { RestClient } from './rest-client';

/**
 * Reads the description of the running site from the API.
 */
@Injectable({ providedIn: 'root' })
export class SiteApiService {
  private readonly client = inject(RestClient);
  private site?: Promise<SiteResponse>;

  /**
   * Loads the site's description, once unless it fails.
   *
   * @returns The description.
   * @throws HttpErrorResponse when the request fails.
   */
  getSite(): Promise<SiteResponse> {
    this.site ??= this.client.get<SiteResponse>('site').catch((error: unknown) => {
      this.site = undefined;
      throw error;
    });
    return this.site;
  }

  /**
   * Loads the site's description again, because the site can have changed while the app is open.
   *
   * @returns The description.
   * @throws HttpErrorResponse when the request fails.
   */
  async reloadSite(): Promise<SiteResponse> {
    const site = await this.client.get<SiteResponse>('site');
    this.site = Promise.resolve(site);
    return site;
  }
}
