// @ts-check
const eslint = require('@eslint/js');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

module.exports = tseslint.config(
  { ignores: ['dist/**', '.angular/**', '.worktrees/**', 'tmp/**', 'coverage/**', 'node_modules/**', '.superpowers/**'] },
  {
    files: ['**/*.ts'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended, ...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', ignoreRestSiblings: true }],
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'app', style: 'camelCase' }],
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'app', style: 'kebab-case' }],
    },
  },
  {
    // The separate admin app shares nothing with the game but the API and the protocol types.
    files: ['projects/admin/**/*.ts'],
    rules: {
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'adm', style: 'camelCase' }],
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'adm', style: 'kebab-case' }],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'content', message: 'The admin app does not import game content: the server supplies what it needs.' },
            { name: 'engine', message: 'The admin app does not import the game engine.' },
            { name: 'bots', message: 'The admin app does not import the bots.' },
          ],
          patterns: [
            { group: ['@angular/material', '@angular/material/*', '@angular/cdk', '@angular/cdk/*'], message: 'The admin app has its own plain styles: no Angular Material or CDK.' },
            { group: ['**/projects/app/**', '**/app/src/app/**'], message: 'The admin app shares no code with the game app.' },
            { group: ['content/*', 'engine/*', 'bots/*', '**/projects/content/**', '**/projects/engine/**', '**/projects/bots/**', '**/projects/server/**', '**/projects/sim/**', '**/content/src/**', '**/engine/src/**', '**/bots/src/**', '**/server/src/**', '**/sim/src/**'], message: 'The admin app imports no game, engine, bot or server code: only the protocol types.' },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    rules: {},
  },
);
