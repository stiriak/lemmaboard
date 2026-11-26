// ESLint finds likely mistakes in the code (unused variables, forgotten awaits, ...).
// Formatting (spaces, quotes) is Prettier's job, not ESLint's.
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['**/node_modules/', '**/dist/', 'assets/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
);
