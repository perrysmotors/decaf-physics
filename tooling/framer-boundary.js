import path from "node:path";

// The Framer folder uses the public package as an outside consumer would, so
// the package never depends on Framer. This rule keeps relative imports from
// crossing its edge in either direction: Framer files reach the engine only
// by package name, and nothing else reaches into the Framer folder at all.

const FRAMER_FOLDER = "framer";

function isInside(folder, file) {
  const relative = path.relative(folder, file);
  return !relative.startsWith("..") && !path.isAbsolute(relative);
}

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      leaving:
        "Framer files import the engine by package name ('decaf-physics' or 'decaf-physics/react'), never by a relative path out of the Framer folder.",
      entering:
        "Nothing outside the Framer folder may import from it. The Framer components are a consumer of the package, not part of it.",
    },
  },
  create(context) {
    const framer = path.resolve(context.cwd, FRAMER_FOLDER);
    const fileIsFramer = isInside(framer, context.filename);

    function check(source) {
      // Only string literals can be checked, and only relative ones matter.
      if (typeof source?.value !== "string") return;
      if (!source.value.startsWith(".")) return;

      const target = path.resolve(path.dirname(context.filename), source.value);
      const targetIsFramer = isInside(framer, target);
      if (fileIsFramer === targetIsFramer) return;

      context.report({
        node: source,
        messageId: fileIsFramer ? "leaving" : "entering",
      });
    }

    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source),
    };
  },
};
