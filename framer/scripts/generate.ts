// Writes the files that go into Framer (see docs/adr/0001): one shared code
// file holding the engine and React bindings, bundled, and one code file per
// source file in `src/`, importing the shared file as a local code file.
//
// Source files are copied as they are, comments and all, since Framer reads
// the layout annotations above each component. Only their import paths
// change: the package's two entry points become the shared file, and a
// relative import of another source file becomes that file's Framer name.
// Every file written is then parsed, its imports checked, and all of them
// type-checked together as Framer would.
//
// A file in `src/` whose name starts with a capital is a component and keeps
// its name in Framer. Any other is a helper and is named after the package,
// so `shared.tsx` becomes `DecafShared.tsx`.

import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { build, type Rolldown } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const framer = path.resolve(here, "..");
const sources = path.join(framer, "src");
const output = path.join(framer, "generated");
// The package, mapped to its local source as everywhere else in the repo.
const repo = path.resolve(framer, "..");
const PACKAGE = ["decaf-physics", "decaf-physics/react"];

const SHARED = "DecafPhysics.tsx";
const local = (name: string) => `./${name}`;

/** The Framer code file name for a source file. */
function framerName(file: string): string {
  const base = path.basename(file).replace(/\.(js|ts|tsx)$/, "");
  const isComponent = /^[A-Z]/.test(base);
  return isComponent
    ? `${base}.tsx`
    : `Decaf${base[0]!.toUpperCase()}${base.slice(1)}.tsx`;
}

async function bundleShared(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "warn",
    root: framer,
    resolve: {
      alias: [
        {
          find: "decaf-physics/react",
          replacement: path.join(repo, "src/react/index.ts"),
        },
        {
          find: "decaf-physics",
          replacement: path.join(repo, "src/core/index.ts"),
        },
      ],
    },
    build: {
      write: false,
      minify: false,
      lib: {
        entry: path.join(here, "shared-entry.js"),
        formats: ["es"],
        fileName: "shared",
      },
      rolldownOptions: { external: [/^react($|\/)/] },
    },
  });
  const outputs = (
    Array.isArray(result) ? result : [result]
  ) as Rolldown.RolldownOutput[];
  const chunks = outputs.flatMap((each) =>
    each.output.filter((file) => file.type === "chunk"),
  );
  if (chunks.length !== 1) {
    throw new Error(`Expected one bundled chunk, got ${chunks.length}.`);
  }
  return chunks[0]!.code;
}

/**
 * The bundle with its exports typed `any`.
 *
 * The bundle is plain JavaScript, so Framer would infer each component's
 * props from its code and read every prop with no default as required. The
 * source files are checked against the package's real types in this repo;
 * in Framer they only need to compile.
 */
function untyped(bundle: string): string {
  const exports = [...bundle.matchAll(/^export \{([^}]*)\};?[ \t]*$/gm)];
  if (exports.length !== 1) {
    throw new Error(
      `Expected one export list in the bundle, got ${exports.length}.`,
    );
  }
  const names = exports[0]![1]!.split(",").map((each) => {
    const [inside, outside = inside] = each.trim().split(/\s+as\s+/);
    return { inside: inside!, outside: outside! };
  });
  const lines = [
    ...names.map(
      ({ inside, outside }) => `const ${outside}$any: any = ${inside};`,
    ),
    `export { ${names
      .map(({ outside }) => `${outside}$any as ${outside}`)
      .join(", ")} };`,
  ];
  return bundle.replace(exports[0]![0], lines.join("\n"));
}

/** The licence in `folder`, as comment lines. */
async function licenceLines(folder: string): Promise<string[]> {
  const licence = await readFile(path.join(folder, "LICENSE"), "utf8");
  return licence
    .trim()
    .split("\n")
    .map((line) => `// ${line}`.trimEnd());
}

async function sharedHeader(): Promise<string> {
  const { version } = JSON.parse(
    await readFile(path.join(repo, "package.json"), "utf8"),
  );
  return [
    "// @ts-nocheck",
    `// decaf-physics ${version}: the engine and React bindings, bundled for Framer.`,
    "// Generated: do not edit. Regenerate it from the package instead.",
    "//",
    ...(await licenceLines(repo)),
    "",
    "",
  ].join("\n");
}

/** Every import or re-export path in `code`, with where it sits. */
function importPaths(file: string, code: string) {
  const source = ts.createSourceFile(
    file,
    code,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: {
    path: string;
    start: number;
    end: number;
    typeOnly: boolean;
  }[] = [];
  for (const statement of source.statements) {
    if (
      (ts.isImportDeclaration(statement) ||
        ts.isExportDeclaration(statement)) &&
      statement.moduleSpecifier &&
      ts.isStringLiteral(statement.moduleSpecifier)
    ) {
      const specifier = statement.moduleSpecifier;
      const typeOnly = ts.isImportDeclaration(statement)
        ? !!statement.importClause?.isTypeOnly
        : statement.isTypeOnly;
      found.push({
        path: specifier.text,
        // Inside the quotes.
        start: specifier.getStart(source) + 1,
        end: specifier.getEnd() - 1,
        typeOnly,
      });
    }
  }
  // Dynamic imports and require calls are not allowed at all.
  if (/\bimport\s*\(|\brequire\s*\(/.test(code)) {
    found.push({ path: "<dynamic>", start: 0, end: 0, typeOnly: false });
  }
  return found;
}

/** A source file with its imports pointed at the Framer code files. */
function rewrite(file: string, code: string): string {
  let result = code;
  // From the end, so earlier positions stay put.
  for (const found of importPaths(file, code).reverse()) {
    let next: string | undefined;
    if (PACKAGE.includes(found.path)) {
      // The shared file is plain JavaScript: it has values, not types.
      if (found.typeOnly) {
        throw new Error(
          `${file}: type imports from "${found.path}" cannot reach Framer. Use a local type.`,
        );
      }
      next = local(SHARED);
    } else if (found.path.startsWith(".")) {
      next = local(framerName(found.path));
    }
    if (next) {
      result = result.slice(0, found.start) + next + result.slice(found.end);
    }
  }
  return result;
}

/** Fails unless `code` parses and imports only from `allowed`. */
function check(name: string, code: string, allowed: Set<string>) {
  const { diagnostics = [] } = ts.transpileModule(code, {
    fileName: name,
    reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.Preserve },
  });
  if (diagnostics.length > 0) {
    const messages = diagnostics.map((diagnostic) =>
      ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
    );
    throw new Error(`${name} does not parse:\n${messages.join("\n")}`);
  }
  for (const found of importPaths(name, code)) {
    if (!allowed.has(found.path)) {
      throw new Error(`${name} imports "${found.path}", which Framer lacks.`);
    }
  }
}

const files = (await readdir(sources)).filter((file) => /\.tsx?$/.test(file));
const written = new Map<string, string>();

written.set(SHARED, (await sharedHeader()) + untyped(await bundleShared()));
const framerLicence = (await licenceLines(path.join(repo, "framer"))).join(
  "\n",
);
for (const file of files) {
  const code = await readFile(path.join(sources, file), "utf8");
  const header = `// Generated from framer/src/${file}: do not edit.\n//\n${framerLicence}\n\n`;
  written.set(framerName(file), header + rewrite(file, code));
}

// React comes from Framer itself. The shared file needs nothing else; the
// others may use Framer's API and the code files written here.
const fromFramer = ["react", "react/jsx-runtime"];
const neighbours = [...written.keys()].map(local);
for (const [name, code] of written) {
  const allowed =
    name === SHARED
      ? new Set(fromFramer)
      : new Set([...fromFramer, "framer", ...neighbours]);
  check(name, code, allowed);
}
for (const file of files.filter((file) => /^[A-Z]/.test(file))) {
  const name = framerName(file);
  const annotated =
    /@framerSupportedLayoutWidth[^/]*\*\/\s*export default function/;
  if (!annotated.test(written.get(name)!)) {
    throw new Error(
      `${name}: its layout annotations must sit right above "export default function".`,
    );
  }
}

/**
 * Fails unless the written files type-check together, as Framer checks them.
 *
 * Framer infers types from the shared file's plain JavaScript, so a mismatch
 * there (a prop it reads as required, say) only shows up across files. The
 * source files' own check in this repo runs against the package's real
 * types and cannot see it.
 */
function typecheck() {
  const program = ts.createProgram({
    rootNames: [...written.keys()].map((name) => path.join(output, name)),
    options: {
      target: ts.ScriptTarget.ES2022,
      lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.ReactJSX,
      strict: true,
      // Framer does not report these: a callback given an untyped shared
      // value compiles there with no error.
      noImplicitAny: false,
      skipLibCheck: true,
      noEmit: true,
      allowImportingTsExtensions: true,
      types: [],
    },
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.length > 0) {
    const host = {
      getCanonicalFileName: (name: string) => name,
      getCurrentDirectory: () => repo,
      getNewLine: () => "\n",
    };
    throw new Error(
      `The Framer files do not type-check together:\n${ts.formatDiagnostics(diagnostics, host)}`,
    );
  }
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const [name, code] of written) {
  await writeFile(path.join(output, name), code);
}
typecheck();
console.log(`Framer files written to ${path.relative(repo, output)}/:`);
for (const name of written.keys()) console.log(`  ${name}`);
