import { inject, Injectable } from '@angular/core';
import type { ExportPart } from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

const MAX_ATTEMPTS = 3;

/**
 * Loads everything that is stored about the user.
 */
@Injectable({ providedIn: 'root' })
export class ExportApiService {
  private readonly client = inject(RestClient);

  /**
   * Loads all parts and puts them together. It starts again when the data changed meanwhile.
   *
   * @param userId - The user.
   * @returns What the file has.
   * @throws HttpErrorResponse when a request fails, or another user has signed in.
   * @throws Error when the data changed each time.
   */
  async load(userId: string): Promise<object> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const file = await this.loadOnce(userId);
      if (file) {
        return file;
      }
    }
    throw new Error('The data changes all the time');
  }

  private async loadOnce(userId: string): Promise<object | null> {
    const first = await this.loadPart(userId, 0);
    const file = { ...first.file };
    let hasMore = first.hasMore;
    for (let number = 1; hasMore; number++) {
      const part = await this.loadPart(userId, number);
      if (part.state !== first.state) {
        return null;
      }
      for (const [name, rows] of Object.entries(part.file)) {
        const earlier = file[name];
        if (Array.isArray(rows) && Array.isArray(earlier)) {
          file[name] = earlier.concat(rows);
        }
      }
      hasMore = part.hasMore;
    }
    return file;
  }

  private loadPart(userId: string, part: number): Promise<ExportPart> {
    return this.client.get<ExportPart>(`export?userId=${userId}&part=${part}`);
  }
}
