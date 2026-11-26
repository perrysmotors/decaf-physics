import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// The demo imports the package by name, as an outside consumer would, and the
// name points at local source. The longer name goes first.
// The build only proves the demo builds, so it goes where no search for
// source and no published package will pick up its minified bundle.
export default defineConfig({
  build: { outDir: "../node_modules/.cache/demo", emptyOutDir: true },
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
