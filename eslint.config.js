import js from "@eslint/js";
import tseslint from "typescript-eslint";
import framerBoundary from "./tooling/framer-boundary.js";

export default tseslint.config(
  { ignores: ["dist/", ".claude/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    plugins: { decaf: { rules: { "framer-boundary": framerBoundary } } },
    rules: { "decaf/framer-boundary": "error" },
  },
  {
    // Scripts run by Node. Plain JavaScript has no types to say so.
    files: ["tooling/**/*.js"],
    languageOptions: { globals: { console: "readonly" } },
  },
);
