/**
 * The developer's email address on the privacy page, which Open Food Facts gets with each lookup.
 *
 * It is public. While it is empty, the page has no contact and the live site can't be released.
 */
export const CONTACT_EMAIL: string = '';

/**
 * Checks an email address. It allows only characters that are safe in a link and in a header.
 *
 * @param text - The address.
 * @returns Whether it is one.
 */
export function isEmail(text: string): boolean {
  return /^[a-z0-9._+-]+@([a-z0-9-]+\.)+[a-z]{2,}$/i.test(text);
}
