// Fails on words GLOSSARY.md says to avoid, in code, tests and docs.
//
// Only phrases that are never right in this repo are listed. Many of the
// glossary's other avoided words have plain meanings too (`document.body`,
// the demo's scenes, the spec's `tick` parameter), so they are left to review.
// Add a phrase here when review catches one drifting in.
//
//   node tooling/check-glossary.js [file...]
//
// With no files, it checks every tracked file in scope.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const AVOID = [
  { pattern: /\bat rest\b/i, use: "settled, or still" },
  { pattern: /\b(come|comes|coming|came) to rest\b/i, use: "settle" },
  { pattern: /\bidle\b/i, use: "settled" },
  { pattern: /\brest position\b/i, use: "Home" },
  { pattern: /\breturn spring\b/i, use: "Tether" },
  { pattern: /\b(viscosity|damping)\b/i, use: "Drag" },
  { pattern: /\b(repeller|magnet)\b/i, use: "Attractor" },
];

// GLOSSARY.md names the words on purpose, and the brief predates it.
const SCOPE =
  /^(src|tests|demo|tooling|framer\/src)\/|^(framer\/)?(README|NOTES)\.md$/;
const SELF = "tooling/check-glossary.js";

const given = process.argv.slice(2);
const files = (
  given.length > 0
    ? given.map((file) => file.replace(`${process.cwd()}/`, ""))
    : execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n")
).filter((file) => SCOPE.test(file) && file !== SELF);

const found = [];
for (const file of files) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, index) => {
      for (const { pattern, use } of AVOID) {
        const match = line.match(pattern);
        if (match) {
          found.push(`${file}:${index + 1}: "${match[0]}": use ${use}`);
        }
      }
    });
}

if (found.length > 0) {
  console.error(
    `Words GLOSSARY.md says to avoid:\n${found.join("\n")}\n\nSee GLOSSARY.md.`,
  );
  process.exitCode = 1;
}
