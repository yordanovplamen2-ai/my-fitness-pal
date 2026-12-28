import { randomBytes } from 'node:crypto';

/**
 * Creates an unguessable token of 256 bits.
 *
 * @returns The token, safe in cookies and URLs.
 */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}
