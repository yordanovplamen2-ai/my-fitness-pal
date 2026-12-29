import { inject, Injectable } from '@angular/core';
import type { ExportPart } from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';
import { signalPerUser } from '../core/signal-per-user';

const FILE_NAME = 'calorie-tracker-export.json';
const MAX_ATTEMPTS = 3;

/**
 * Loads everything that is stored about the user. It continues when the user leaves the page.
 */
@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly client = inject(RestClient);

  readonly state = signalPerUser<'start' | 'loading' | 'failed'>('start');
  /** Waits for a tap, because the share sheet only opens shortly after one. */
  readonly unsaved = signalPerUser<File | null>(null);

  /**
   * Loads all parts and puts them together. It starts again when the data changed meanwhile.
   *
   * @param userId - The user.
   * @returns The file.
   * @throws HttpErrorResponse when a request fails, or another user has signed in.
   * @throws Error when the data changed each time.
   */
  async load(userId: string): Promise<File> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const data = await this.loadOnce(userId);
      if (data) {
        return new File([JSON.stringify(data, null, 1)], FILE_NAME, { type: 'application/json' });
      }
    }
    throw new Error('The data changes all the time');
  }

  private async loadOnce(userId: string): Promise<object | null> {
    const first = await this.loadPart(userId, 0);
    const data = { ...first.file };
    let hasMore = first.hasMore;
    for (let number = 1; hasMore; number++) {
      const part = await this.loadPart(userId, number);
      if (part.state !== first.state) {
        return null;
      }
      for (const [name, rows] of Object.entries(part.file)) {
        const earlier = data[name];
        if (Array.isArray(rows) && Array.isArray(earlier)) {
          data[name] = earlier.concat(rows);
        }
      }
      hasMore = part.hasMore;
    }
    return data;
  }

  private loadPart(userId: string, part: number): Promise<ExportPart> {
    return this.client.get<ExportPart>(`export?userId=${userId}&part=${part}`);
  }
}
