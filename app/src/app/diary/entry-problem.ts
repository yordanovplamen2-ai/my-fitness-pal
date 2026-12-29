import { HttpErrorResponse } from '@angular/common/http';

/** Why a food or saved meal was not added. */
export const ENTRY_PROBLEMS = ['failed', 'gone', 'changed', 'tooHeavy'] as const;
export type EntryProblem = (typeof ENTRY_PROBLEMS)[number];

/**
 * Finds out why an entry was not saved.
 *
 * @param error - The error of the request.
 * @returns The problem. After `failed`, the entry can be stored, because only the answer was lost.
 */
export function describeProblem(error: unknown): EntryProblem {
  switch (error instanceof HttpErrorResponse && error.status) {
    case 404:
      return 'gone';
    // Its owner removed or changed the serving.
    case 400:
      return 'changed';
    // The foods of a saved meal got heavier.
    case 422:
      return 'tooHeavy';
    default:
      return 'failed';
  }
}
