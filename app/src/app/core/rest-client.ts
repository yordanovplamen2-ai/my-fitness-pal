import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

const BASE_URL = '/api';

/**
 * Sends requests to our API and returns promises, so no other code needs RxJS.
 */
@Injectable({ providedIn: 'root' })
export class RestClient {
  private readonly http = inject(HttpClient);

  /**
   * Sends a GET request.
   *
   * @param path - The path below `/api`, without a leading slash.
   * @returns The response body.
   * @throws HttpErrorResponse when the request fails.
   */
  get<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(`${BASE_URL}/${path}`));
  }

  /**
   * Sends a DELETE request.
   *
   * @param path - The path below `/api`, without a leading slash.
   * @throws HttpErrorResponse when the request fails.
   */
  async delete(path: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${BASE_URL}/${path}`));
  }
}
