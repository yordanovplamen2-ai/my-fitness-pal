/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { theme } from './theme';

/** Parts of PrimeNG without a look of their own. */
const WITHOUT_STYLE = ['api', 'config'];

describe('theme', () => {
  it('should style every PrimeNG component that the app uses', () => {
    const sources = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .map((file) => readFileSync(`src/${file}`, 'utf8'));
    const used = new Set(
      sources.flatMap((source) =>
        [...source.matchAll(/from 'primeng\/(\w+)'/g)].map(([, name]) => name),
      ),
    );
    const { components } = (theme as { preset: { components: object } }).preset;

    expect(used).toContain('button');
    expect(
      [...used].filter((name) => !WITHOUT_STYLE.includes(name) && !(name in components)),
    ).toEqual([]);
  });
});
