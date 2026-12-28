import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const importing = (...patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
});

const notFrom = (group, message) => ({ group, message });

const IMPURE = ['fetch', 'WebSocket', 'localStorage', 'setTimeout', 'setInterval', 'console'];
const SCREEN_SYNTAX = [
  'ForStatement',
  'ForOfStatement',
  'ForInStatement',
  'WhileStatement',
  'BinaryExpression[operator=/^[-+*\\u002F%]$/]',
];

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/generated/',
    '.cache/',
    '**/.wrangler/',
    'docs/',
    'test-results/',
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      complexity: ['error', 10],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/dot-notation': 'off',
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      '@typescript-eslint/no-unnecessary-type-parameters': 'off',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { parserOptions: { projectService: false } },
  },
  {
    files: ['packages/core/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      ...importing(
        notFrom(
          ['node:*', 'cloudflare:*', '@cooking-assistant/*', '**/site/**', '**/worker/**'],
          'Core is pure: it imports nothing from the other packages or the platform.',
        ),
      ),
      'no-restricted-globals': ['error', ...IMPURE],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Core has no clock: pass the time in.' },
        { object: 'Math', property: 'random', message: 'Core is repeatable: pass randomness in.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Core has no clock: pass the time in.',
        },
      ],
    },
  },
  {
    files: ['packages/site/src/screens/**/*.tsx'],
    rules: {
      complexity: ['error', 4],
      'no-restricted-globals': ['error', ...IMPURE],
      'no-restricted-syntax': [
        'error',
        ...SCREEN_SYNTAX.map((selector) => ({
          selector,
          message: 'Screens hold layout only. Put logic in core or a component.',
        })),
      ],
    },
  },
  {
    files: ['packages/site/**/*.{ts,tsx}'],
    rules: importing(
      notFrom(
        ['**/worker/**', '@cooking-assistant/worker'],
        'The site talks to the Worker over its API only.',
      ),
    ),
  },
  {
    files: ['packages/worker/**/*.ts'],
    rules: importing(
      notFrom(
        ['**/site/**', '@cooking-assistant/site'],
        'The Worker serves the built site and imports none of it.',
      ),
    ),
  },
);
