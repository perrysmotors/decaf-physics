import { ESLint } from "eslint";
import { expect, test } from "vitest";

// Lints a snippet as if it were a file at the given path in this repo, and
// returns only the Framer boundary errors.
async function boundaryErrors(filePath: string, code: string) {
  const eslint = new ESLint();
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter(
    (message) => message.ruleId === "decaf/framer-boundary",
  );
}

test("a Framer file may not import by relative path from outside the Framer folder", async () => {
  const errors = await boundaryErrors(
    "framer/World.tsx",
    'import { step } from "../src/core/index.js";\n',
  );
  expect(errors).toHaveLength(1);
});

test("a nested Framer file may not climb out of the Framer folder", async () => {
  const errors = await boundaryErrors(
    "framer/build/generate.ts",
    'export * from "../../src/react/index.js";\n',
  );
  expect(errors).toHaveLength(1);
});

test("a Framer file may import its neighbours and the public entry points", async () => {
  const errors = await boundaryErrors(
    "framer/build/generate.ts",
    [
      'import "../shared.js";',
      'import "./helper.js";',
      'import "decaf-physics";',
      'import "decaf-physics/react";',
      "",
    ].join("\n"),
  );
  expect(errors).toHaveLength(0);
});

test.each([
  ["the engine", "src/core/index.ts", "../../framer/World.js"],
  ["the bindings", "src/react/index.ts", "../../framer/World.js"],
  ["the demo", "demo/main.tsx", "../framer/World.js"],
])("%s may not import from the Framer folder", async (_, filePath, source) => {
  const errors = await boundaryErrors(
    filePath,
    `import { World } from "${source}";\n`,
  );
  expect(errors).toHaveLength(1);
});

test("a dynamic import across the boundary is caught too", async () => {
  const errors = await boundaryErrors(
    "demo/main.tsx",
    'await import("../framer/World.js");\n',
  );
  expect(errors).toHaveLength(1);
});
