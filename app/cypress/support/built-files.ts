import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BUILT_FILES = join(import.meta.dirname, '../../dist/app/browser');

/**
 * Finds the hosts in the addresses of the built app.
 *
 * It can't see an address that the code puts together from parts.
 *
 * @returns The hosts, sorted.
 */
export function findHostsInBuiltFiles(): string[] {
  const hosts = readdirSync(BUILT_FILES, { recursive: true, encoding: 'utf8' })
    .map((name) => join(BUILT_FILES, name))
    .filter((path) => statSync(path).isFile() && /\.(js|css|html|json)$/.test(path))
    .flatMap((path) => [...readFileSync(path, 'utf8').matchAll(/\/\/([a-z0-9.-]+\.[a-z]{2,})\b/gi)])
    .map(([, host]) => host.toLowerCase());
  return [...new Set(hosts)].sort();
}
