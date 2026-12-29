import { MAX_SAVE_ATTEMPTS, type SaveMyFoodRequest } from '@calorie-tracker/shared';

/** A save that was sent without an answer so far. It can be stored already. */
export interface SaveAttempt {
  readonly revision: string;
  /** What was sent, as JSON. */
  readonly content: string;
}

/**
 * Names the next save. The same content keeps its revision, and a changed one gets another.
 *
 * @param attempts - The earlier attempts.
 * @param content - What is being saved.
 * @returns All attempts, with the next one at the end.
 */
export function addAttempt(
  attempts: readonly SaveAttempt[],
  content: object,
): readonly SaveAttempt[] {
  const next = { revision: crypto.randomUUID(), content: JSON.stringify(content) };
  return attempts.at(-1)?.content === next.content
    ? attempts
    : [...attempts, next].slice(-MAX_SAVE_ATTEMPTS);
}

/**
 * Tells the API what a save replaces.
 *
 * @param basedOn - The revision that was edited, or `null` for something new.
 * @param attempts - All attempts, with the one that is being sent at the end.
 * @returns A part of the request.
 */
export function toRevisions(
  basedOn: string | null,
  attempts: readonly SaveAttempt[],
): Pick<SaveMyFoodRequest, 'basedOn' | 'revision' | 'attempts'> {
  const revisions = attempts.map(({ revision }) => revision);
  return {
    basedOn,
    revision: revisions[revisions.length - 1],
    attempts: revisions.slice(0, -1),
  };
}
