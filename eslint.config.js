import js from "@eslint/js";
import tseslint from "typescript-eslint";
import framerBoundary from "./tooling/framer-boundary.js";

export default tseslint.config(
  { ignores: ["dist/", ".claude/", "**/generated/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    plugins: { decaf: { rules: { "framer-boundary": framerBoundary } } },
    rules: { "decaf/framer-boundary": "error" },
  },
  {
    // `decaf-physics/internal/tilt` is a path alias for the test harnesses
    // alone, to empty the page's Tilt store. It is not part of the package,
    // so source, the demo and the Framer components never import it.
    files: ["**/*.{ts,tsx,js}"],
    ignores: ["tests/**", "framer/tests/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "decaf-physics/internal/tilt",
              message:
                "For the test harnesses only: it is not part of the package.",
            },
          ],
        },
      ],
    },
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
    // Boxes on screen may be scaled by an ancestor's transform (a zoomed
    // Framer canvas), so they are read only through measure.ts, which turns
    // them into the World's own pixels.
    files: ["src/**", "framer/src/**"],
    ignores: ["src/react/measure.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          property: "getBoundingClientRect",
          message:
            "Measure through src/react/measure.ts, which converts screen pixels to the World's own.",
        },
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
