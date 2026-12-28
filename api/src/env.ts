/**
 * Reads a required environment variable.
 *
 * @param name - The variable's name.
 * @returns Its value.
 * @throws Error when it is missing or empty.
 */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}
