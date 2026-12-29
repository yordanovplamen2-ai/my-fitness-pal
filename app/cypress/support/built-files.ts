import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const BUILT_FILES = join(import.meta.dirname, '../../dist/app/browser');

/** Lists the files of the built app by their path in {@link BUILT_FILES}. */
export function listBuiltFiles(): string[] {
  return readdirSync(BUILT_FILES, { recursive: true, encoding: 'utf8' }).filter((name) =>
    statSync(join(BUILT_FILES, name)).isFile(),
  );
}

/**
 * Finds the hosts in the addresses of the built app.
 *
 * It can't see an address that the code puts together from parts.
 *
 * @returns The hosts, sorted.
 */
export function findHostsInBuiltFiles(): string[] {
  const hosts = listBuiltFiles()
    .filter((name) => /\.(js|css|html|json)$/.test(name))
    .flatMap((name) => [
      ...readFileSync(join(BUILT_FILES, name), 'utf8').matchAll(/\/\/([a-z0-9.-]+\.[a-z]{2,})\b/gi),
    ])
    .map(([, host]) => host.toLowerCase());
  return [...new Set(hosts)].sort();
}
