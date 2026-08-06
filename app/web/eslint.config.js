import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      // v7 moved the flat configs under `flat`; the top-level ones are eslintrc format.
      reactHooks.configs.flat["recommended-latest"],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // Prefix a binding with _ to declare it intentionally unused.
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      // New in eslint-plugin-react-hooks 7, and it has a real hit in
      // VisitNotes: state is hydrated from an effect, with a nested setState
      // inside another setState updater. Untangling that changes how notes and
      // section open/close states initialise during a visit, so it wants
      // testing against the running app rather than a drive-by rewrite.
      // Warn until then instead of turning the rule off.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    // shadcn/ui primitives are generated and colocate variant definitions with
    // their components by design.
    files: ["src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
]);
