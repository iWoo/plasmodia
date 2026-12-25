import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'pixel-game-starter'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
  {
    // The reusable parts (docs/plans/starter-template.md) must work without this game.
    files: ['src/engine/**', 'src/devtools/**', 'src/kit/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['**/game/**', '**/tuning/**', '../*.tsx', '../[A-Z]*', '../uiLook'], caseSensitive: true, message: 'Reusable code must not import from the game: pass it in instead.' }] }],
    },
  },
)
