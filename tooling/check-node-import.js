// Proves the built package loads in plain Node as ES modules. Importing by
// package name goes through the exports map, exactly as a consumer would.
// Run `pnpm build` first.

const entryPoints = ["decaf-physics", "decaf-physics/react"];

for (const name of entryPoints) {
  const module = await import(name);
  console.log(`${name}: ok (${Object.keys(module).join(", ") || "empty"})`);
}
