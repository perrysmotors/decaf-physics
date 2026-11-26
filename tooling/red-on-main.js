// Runs this branch's tests against main's source, to show a new test goes
// red without the change it covers.
//
//   pnpm red-on-main [--base <ref>] [test file or vitest filter...]
//
// It checks out <ref> (main by default) in a temporary worktree, copies this
// working tree's tests/ over it, uncommitted edits included, and runs vitest
// there. Your own working tree is never touched. Exits 0 when the tests fail
// (red, as wanted) and 1 when they pass. Read the output to see they fail for
// the right reason: a test that imports something only this branch adds
// fails on the import, which proves nothing.

import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
let base = "main";
const at = args.indexOf("--base");
if (at !== -1) {
  base = args[at + 1];
  args.splice(at, 2);
}

const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
}).trim();
const scratch = mkdtempSync(path.join(tmpdir(), "red-on-"));
const worktree = path.join(scratch, "repo");

execFileSync("git", ["worktree", "add", "--detach", "-q", worktree, base], {
  cwd: repo,
  stdio: "inherit",
});
try {
  rmSync(path.join(worktree, "tests"), { recursive: true, force: true });
  cpSync(path.join(repo, "tests"), path.join(worktree, "tests"), {
    recursive: true,
  });
  symlinkSync(
    path.join(repo, "node_modules"),
    path.join(worktree, "node_modules"),
  );

  console.log(`Running this branch's tests against ${base}'s source…`);
  const run = spawnSync("pnpm", ["exec", "vitest", "run", ...args], {
    cwd: worktree,
    stdio: "inherit",
  });

  if (run.status === 0) {
    console.error(
      `\nThe tests pass on ${base}: they do not catch what this branch fixes.`,
    );
    process.exitCode = 1;
  } else {
    console.log(
      `\nRed on ${base}, as wanted. Check above that it is red for the right reason.`,
    );
  }
} finally {
  execFileSync("git", ["worktree", "remove", "--force", worktree], {
    cwd: repo,
  });
  rmSync(scratch, { recursive: true, force: true });
}
