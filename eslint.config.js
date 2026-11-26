import js from "@eslint/js";
import tseslint from "typescript-eslint";
import framerBoundary from "./tooling/framer-boundary.js";

export default tseslint.config(
  { ignores: ["dist/", "demo/dist/", ".claude/", "**/generated/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    plugins: { decaf: { rules: { "framer-boundary": framerBoundary } } },
    rules: { "decaf/framer-boundary": "error" },
  },
  {
    // The engine reads no clock, DOM or browser global. The DOM types are
    // visible project-wide for the React layer, so this keeps the engine to it.
    files: ["src/core/**"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...[
          "window",
          "document",
          "performance",
          "requestAnimationFrame",
          "matchMedia",
          "Date",
        ].map((name) => ({
          name,
          message: "The engine reads no clock, DOM or browser global.",
        })),
      ],
    },
  },
  {
    // Scripts run by Node. Plain JavaScript has no types to say so.
    files: ["tooling/**/*.js"],
    languageOptions: {
      globals: Object.fromEntries(
        [
          "console",
          "process",
          "setTimeout",
          "Buffer",
          "fetch",
          "WebSocket",
        ].map((name) => [name, "readonly"]),
      ),
    },
  },
);
