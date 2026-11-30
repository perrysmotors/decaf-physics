import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    // The package name points at local source, so tests use the public entry
    // points exactly as an outside consumer would. The longer name goes first.
    alias: [
      // Not part of the package: the Framer tests empty the page's Tilt
      // store through it, since the Framer folder imports nothing by path.
      {
        find: "decaf-physics/internal/tilt",
        replacement: source("./src/react/tilt.ts"),
      },
      {
        find: "decaf-physics/react",
        replacement: source("./src/react/index.ts"),
      },
      { find: "decaf-physics", replacement: source("./src/core/index.ts") },
      // The `framer` package holds types only; the Framer tests use this.
      { find: /^framer$/, replacement: source("./framer/tests/framer.ts") },
    ],
  },
  test: {
    include: ["tests/**/*.test.{ts,tsx}", "framer/tests/**/*.test.{ts,tsx}"],
  },
});
