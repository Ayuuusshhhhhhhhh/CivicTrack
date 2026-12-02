// Single flat ESLint config for the whole monorepo.
// Server and client share TypeScript rules; React-specific rules apply to the client only.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['**/dist', '**/node_modules', '**/coverage'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['server/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['client/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // Dev-only Node scripts (browser checks) that live in the client folder.
    // Also the root scripts/ (the e2e runner) and tool configs.
    files: ['client/scripts/**/*.mjs', 'scripts/**/*.mjs', '*.config.ts', '*/*.config.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // The route table is configuration, not a component module; editing it
    // triggers a full reload either way, so Fast Refresh rules don't apply.
    files: ['client/src/routes/router.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    // Tests aren't Fast Refresh modules.
    files: ['client/src/**/*.test.{ts,tsx}', 'client/src/test/**'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
);
