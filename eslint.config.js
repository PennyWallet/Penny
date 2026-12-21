// Draft ESLint flat config with the Constraints.md bans (ROADMAP R1.04).
// Needs `eslint`, `typescript-eslint` installed (R1.02). Editing needs the user's OK (Constraints.md §1.3).
import tseslint from 'typescript-eslint';

const MONEY_DIRS = [
  'packages/core/src/money/**',
  'packages/core/src/decide/**',
  'packages/core/src/protocols/**',
  'packages/core/src/pipeline/**',
];

export default tseslint.config(
  { ignores: ['**/dist/**', '**/.output/**', '**/.wxt/**', '**/target/**', 'node_modules/**'] },
  ...tseslint.configs.strict,
  {
    rules: {
      'no-eval': 'error',
      'no-new-func': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      // Stubs and interface implementations keep unused parameters named `_x`.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Never render merchant content as HTML (Constraints.md §3.2).' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Never render merchant content as HTML (Constraints.md §3.2).',
        },
      ],
    },
  },
  {
    files: MONEY_DIRS,
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'parseFloat', message: 'Money is bigint. Use parseAmount (Constraints.md §3.2).' },
        { name: 'parseInt', message: 'Money is bigint. Use parseAmount (Constraints.md §3.2).' },
        { name: 'Number', message: 'Money is bigint. Use parseAmount (Constraints.md §3.2).' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'round', message: 'No float rounding on money.' },
      ],
    },
  },
  {
    files: ['packages/core/**'],
    rules: { 'no-console': 'error' },
  },
);
