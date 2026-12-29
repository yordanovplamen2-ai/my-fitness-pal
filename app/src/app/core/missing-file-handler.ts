import { ErrorHandler, inject, Injectable, Injector } from '@angular/core';
import { AppUpdates } from './app-updates';

/** What the browsers and Angular's `@defer` say when a file of the app does not load. */
const MISSING_FILE = /imported module|module script|JavaScript MIME type|NG0750/i;

/**
 * Finds errors of files that are gone from the server, because it has another version by now. This only
 * happens before the service worker has all files, or without one.
 */
@Injectable()
export class MissingFileHandler extends ErrorHandler {
  private readonly injector = inject(Injector);

  /**
   * Logs an error, and notes a missing file.
   *
   * @param error - The error.
   */
  override handleError(error: unknown): void {
    super.handleError(error);
    if (MISSING_FILE.test(String(error))) {
      // Not injected at the start, because Angular needs this class first.
      this.injector.get(AppUpdates).noteMissingFile();
    }
  }
}
