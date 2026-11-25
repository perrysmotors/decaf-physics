import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// The demo imports the package by name, as an outside consumer would, and the
// name points at local source. The longer name goes first.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: "decaf-physics/react",
        replacement: source("../src/react/index.ts"),
      },
      { find: "decaf-physics", replacement: source("../src/core/index.ts") },
    ],
  },
});
