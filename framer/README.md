# decaf-physics for Framer

Framer code components that make layers on a Framer site float, collide, get thrown about and spring back, with no code: a **World** you connect a Stage to, and a **Particle** that gives one layer settings of its own.

## Licence

The contents of this folder are **not** covered by the MIT licence at the root of this repository. Copyright Giles Perry. All rights reserved.

The generated shared file (`DecafPhysics.tsx`) bundles the MIT-licensed decaf-physics package and carries its licence notice.

## What is here

- `src/`: the component sources. Each file whose name starts with a capital is one Framer component; the others are helpers. They import the engine only by package name (`decaf-physics`, `decaf-physics/react`), as an outside consumer would.
- `scripts/generate.ts`: writes the paste-ready files into `generated/` (see `docs/adr/0001`). Run it with `pnpm generate` here, or `pnpm framer` from the repo root.
- `generated/`: not committed. One shared code file holding the engine and bindings, plus one code file per source file, importing the shared file as a local Framer code file. Paste each into a Framer code file of the same name.
- `NOTES.md`: what has and has not been checked in Framer, and exactly what to test.
- `docs/adr/`: decisions about this folder.

## Setup guide

The designer's setup guide will be written here.
