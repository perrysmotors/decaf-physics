---
name: push-to-framer
description: Put the generated Framer code files into a Framer project through the Framer MCP. Use when asked to test, try or update the Framer components in Framer.
---

# Push to Framer

The files are too large to pass inside an `exec` program (`DecafPhysics.tsx` is over 40 KB), so each one goes up as an upload, and an `exec` program fetches it and writes it as a code file.

The target is the **decaf-physics scratch** project, `JgLWy7gfU7qPndI2DQyx`, unless the user names another.

## Steps

1. **Generate.** Run `pnpm framer`. It writes `framer/generated/` and fails if the files do not type-check together, so a failure here is fixed in the repo first. Note each file's length in characters (`node -e` with `readFileSync(...).length`, not `wc -c`, which counts bytes).
2. **Open the project.** `open_project` with the project ID, then follow the instructions it returns.
3. **Upload each file.** For each file, call `create_upload_url` with the file's name ending in `.txt` (for example `World.txt`), then upload it:
   `curl -sS -X PUT -H 'Content-Type: text/plain' --data-binary @framer/generated/World.tsx '<uploadUrl>'`
   The response is `{"url": "https://framerusercontent.com/assets/….txt"}`. Run the uploads in one Bash loop (`while IFS='|' read -r file url`), not one call each.
4. **Write the files in one `exec`.** For each file, `fetch` its asset URL and compare the text's length with step 1. If any differ, stop before writing anything. Then write the shared files first (`DecafPhysics.tsx`, then every other `Decaf*.tsx`), then the components:
   - `api.files.create(path, source)` for a file new to the project;
   - `api.files.write(path, source)` for one already there. It throws if the source is unchanged, so catch that and move on.

   A file new to the project lands at the top of the Assets panel. Move its reference into a folder: a component file into the "Decaf" folder, and a shared file (`Decaf*.tsx`) into the "Decaf internals" folder inside it. Find each folder among `tree.getNodesOfTypes("VirtualFolderNode")` by name, find the `VirtualReferenceNode` whose `reference` is the new file's `CodeFileNode` id, and `tree.move` it into the folder. A file can have no reference at all (seen in the gilesperry project); then insert one in the folder with `tree.insert("VirtualReferenceNode", id, { parent: folder, reference: codeFileId })`. If a folder is missing, create it with `tree.insert("VirtualFolderNode", id, { parent, name })`: "Decaf" under `assetsEntityRoot`, "Decaf internals" under "Decaf".

5. **Recheck.** Framer checks a file only when it is written, and step 4 skips any file whose source is unchanged, so components can report old diagnostics, or `Cannot find module './DecafShared.tsx'` for a shared file it skipped. Touch each file in this order: `DecafPhysics.tsx`, the other shared files (`DecafShared.tsx`, `DecafSound.tsx`), then every component file. A component file is any file in `framer/generated/` not named `Decaf*.tsx`: now `World.tsx`, `Particle.tsx`, `Emitter.tsx`, `Force.tsx` and `Tilt.tsx`. To touch one, read it with `api.files.read`, write it with a trailing newline, then write the original back. Collect `components` and `diagnostics` from each file's last write.

Done when every file reports no `diagnostics` and each component file's component appears in `components`: now `World`, `Particle`, `Emitter`, `Force` and `Tilt`. Report any diagnostics word for word. A diagnostic that `pnpm framer` did not catch means its type check is missing a case Framer checks: say so, since that is a gap to fix in `framer/scripts/generate.ts`.

Putting a test World on a page, or previewing it, is a separate request.
