import { inject, linkedSignal, type WritableSignal } from '@angular/core';
import { SessionService } from '../session/session.service';

/**
 * Creates a signal that starts again when another user signs in while a page is open. Call it in an
 * injection context.
 *
 * @param start - What it starts with.
 * @returns The signal.
 */
export function signalPerUser<T>(start: T): WritableSignal<T> {
  return linkedSignal<unknown, T>({
    source: inject(SessionService).userId,
    computation: () => start,
  });
}
