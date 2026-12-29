import eslint from '@eslint/js';
import angular from 'angular-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/dist/', '**/out-tsc/', '**/coverage/', '**/.angular/', '**/.wrangler/']),
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  {
    files: ['**/*.ts'],
    extends: [eslint.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['app/src/**/*.ts'],
    extends: [angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      'no-restricted-properties': [
        'error',
        ...['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'].map((property) => ({
          property,
          message: 'It uses the language of the browser. Use Numbers or DayNames.',
        })),
      ],
    },
  },
  {
    files: ['app/src/**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[
          // The names of sources are not translated, and say so with `lang`.
          'Text[value=/\\p{L}/u]:not(Element[attributes.0.name="lang"] *)',
          'TextAttribute[name=/^(aria-(label|description)|alt|title|placeholder|label|header|text)$/]',
        ].map((selector) => ({
          selector,
          message: 'Put this text in every file of app/src/i18n.',
        })),
      ],
    },
  },
);
