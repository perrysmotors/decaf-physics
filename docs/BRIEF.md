# Brief: a small particle physics engine for React and Framer

You are building a new open-source TypeScript library from scratch in this empty repo. Read this whole brief before writing anything, then reply with a short plan and any questions before you start coding.

The package is called `decaf-physics`: Coffee-Physics with the CoffeeScript taken out.

## Ownership and licensing

> **Superseded (December 2026).** The repo stays whole. `framer/` is under MIT with the Commons Clause (`framer/LICENSE`), and everything else is MIT (`LICENSE`). The import rule below still holds. The rest of this section is kept as the original brief.

This repo is private for now and will later be split in two:

- **Public, MIT licensed:** the engine, the React bindings, the demo and the tests, published to npm as `decaf-physics`.
- **Private, not open source:** the Framer code components, which the owner intends to sell on the Framer Marketplace.

Build with that split in mind so it is a folder move later, not a refactor:

- Put the MIT `LICENSE` at the repo root and state in `framer/README.md` that the contents of `framer/` are not covered by it and are all rights reserved.
- `framer/` must be self-contained: its own README, its own notes, nothing outside it referring to its internals.
- **Import rule:** files in `framer/` import only from the package's public entry points, `decaf-physics` and `decaf-physics/react`, exactly as an outside consumer would. Never use relative paths into `src/`. Map the package name to the local source for development (TypeScript paths or a workspace link) so this builds and type-checks without publishing. This is also how Framer loads the code, so the files can be pasted into Framer unchanged.
- If a Framer component needs something the package does not export, treat that as a gap in the public API and fix it there.
- Add an automated check that fails if any file in `framer/` imports from outside `framer/` by relative path, and that nothing in `src/` or `demo/` imports from `framer/`.
- The npm package must not include `framer/`.

## What this is and who it is for

A small 2D particle physics engine, plus React bindings, plus a set of Framer code components that let a designer add physics to a Framer site without writing code.

It is inspired by [coffee-physics-ts](https://github.com/perrysmotors/coffee-physics-ts), the owner's TypeScript port of soulwire's Coffee-Physics. Read that repo for the feel of the thing: particles, attraction, collision, springs, wander, edge behaviours. This is a redesign, not a port. Do not copy its structure or API. Credit both projects in the README.

The end user is a designer in Framer. They should be able to drop a World on the canvas, put Particles and Forces in it, adjust a few controls in the property panel, and get something that feels good on a live site. The owner is a product designer who reads code, so the code itself is part of the deliverable: he wants it elegant, readable and well structured.

## What "good" means here

- **Small.** The engine core should be a few hundred lines. If a feature needs a lot of code, question the feature.
- **Readable over clever.** Plain names, short functions, comments that explain why. No abstractions with a single use.
- **Plain data and plain functions.** No class hierarchies, no inheritance. Mutation in place is expected and correct in the simulation loop; do not make the engine immutable.
- **No dependencies in the core.** React is a peer dependency of the bindings only.
- **Honest about limits.** This targets roughly 100 to 200 DOM particles per world. It is not a rigid-body engine.

## Architecture

One package, three layers. Each layer only knows about the one below it.

```
src/core/     the engine: no DOM, no React, no timers
src/react/    hooks and components that bind the engine to DOM elements
framer/       Framer code component files: thin wrappers adding property controls
demo/         a Vite app used as the visual test bed
```

Expose the layers as subpath exports (`decaf-physics` and `decaf-physics/react`).

### Layer 1: the engine core

These decisions are deliberate. Each one fixes a specific problem in coffee-physics-ts.

- **Particles are plain objects** holding numbers: position, previous position, accumulated force, mass, radius, fixed. There is no Vector class. Inline the arithmetic. The old Vector class caused per-frame allocations and a divide-by-zero.
- **Verlet integration only.** Offering three integrators forced a choice on users, and collisions only worked with one of them.
- **Forces and constraints are separate things.** A force is a function that adds to a particle's accumulated force (attraction, gravity, wander, constant force, springs: see `docs/adr/0002-springs-are-forces.md`). A constraint is a function that corrects positions after integration (collision, world bounds). The old engine mixed these under one "Behaviour" class, which is why collision relied on a fragile index trick. Each step is: apply forces, integrate, then solve constraints.
- **Forces and constraints are closures created by small factory functions**, for example `attract(target, options)`. No base class.
- **The caller owns time.** `step(world, dt)` takes the timestep as an argument. Nothing in the core reads a clock, so the engine is deterministic and testable. Provide a separate small fixed-timestep helper that accumulates real time, clamps large gaps and reports an interpolation fraction for smooth rendering on high-refresh displays.
- **No DOM or globals in the core.** The old Gravity class attached a window listener for device tilt. Here gravity is just a value the application can update.
- **Collision is a world-level constraint** over the set of collidable particles. Particles can opt out, and can be added or removed at any time, without pairs being missed. Circles only. Use a simple pair loop, structured so a spatial grid could be added later if benchmarks ever call for one.
- **Springs** connect two particles, and also support "tether to a fixed point" so an element can be pushed and then return home.
- **Numerical safety.** Two particles at exactly the same position must separate cleanly, never produce NaN. Zero mass and zero radius must not break anything.

### Layer 2: React bindings

The rule that shapes this layer: **React never holds simulation state.** Positions live only in the engine. React renders each element once; an animation loop writes `transform` directly to the DOM.

- The engine instance lives outside React state (a ref or a module-level registry). Create it in an effect and destroy it in the cleanup, so StrictMode's double mount is harmless.
- Never read or mutate the engine during render. Only in effects, event handlers and the loop.
- Prop changes flow one way: an effect mutates the existing engine object. Changing a particle's mass must not rebuild the simulation.
- One `requestAnimationFrame` loop per world. It pauses when the world is offscreen or the tab is hidden, and sleeps when the simulation has settled, waking on input.
- The loop owns `transform` on the particle's wrapper element. Nothing else may set it.
- A particle's starting position comes from where layout placed its element. Measure it on mount, relative to the world element, and re-measure when the world resizes.
- Low-frequency events (collided, settled, woke) may reach React through callbacks. Per-frame data never does.
- **One attachment primitive.** The core of this layer is a single way to say "treat this DOM element as a particle": measure it, register a particle, let the loop move it, clean up on unmount. Everything else (the Particle component, a world adopting its children, a future Framer override) is a thin caller of that primitive. Do not write the measuring and registering logic more than once.
- A particle's default radius comes from its element's measured size (half the larger side), with a manual override. Watch the element's size and update the radius when the content changes, for example when text reflows at a breakpoint.
- The loop moves a wrapper, never the content inside it, so the content's own links, hover states and animations keep working.
- Respect `prefers-reduced-motion`: elements stay in their layout positions.
- Nothing touches `window` or `document` at render time, because Framer pre-renders pages.

### Layer 3: Framer code components

Three components, each a thin wrapper over the React layer with property controls.

- **World.** Owns one simulation. Controls: drag/viscosity, gravity, edges (none, bounce, wrap) using its own bounds, collisions on or off, a built-in pointer force (off, attract, repel) that also works with touch, and whether to start when scrolled into view.
- **Particle.** Wraps a connected layer. Controls: mass, radius (automatic from its size, or manual), collides, fixed, wander, tether to origin with a stiffness, draggable.
- **Force.** An attractor or repeller with strength and reach.

#### Attaching Framer layers to particles

A designer needs to make text, frames and components they designed in Framer take part in the simulation. Support two routes in this version:

1. **A Particle wraps a connected layer.** The Particle component declares a slot (a component-instance property control). The designer connects a layer to it, the Particle renders that layer inside its wrapper, and the wrapper becomes the particle. This is the main route and the one with per-particle controls.
2. **A World adopts its children.** The World has a slot of its own. Every direct child of the connected content becomes a particle using the World's default particle settings, so a designer can make a dozen tags float without configuring a dozen Particles. A child that is already a Particle component keeps its own settings and is not adopted twice.

Both routes must go through the single attachment primitive in the React layer.

A third route, a code override applied directly to a canvas layer so it keeps its place in a stack, is out of scope for now. Leave room for it: it would call the same primitive, and would need to drive position through motion values on the layer's style, not by writing `transform` on an element Framer controls.

Things to get right, and to list in `framer/NOTES.md` for testing in Framer:

- How the wrapper sizes to the connected layer, for fixed-size frames and for auto-sized text.
- Whether a bare text layer can be connected, or must be wrapped in a frame first.
- Whether a slotted Particle can find its World by DOM lookup.
- How to identify the direct children of connected content reliably when a World adopts them.

Design points that matter:

- **A Force reads its own element's screen position every frame** and uses that as its target. It does not store a position. This is what makes it compose with Framer: put a Force on a layer with Framer's Drag effect and it becomes a draggable attractor; put it on a looping layer and it orbits; put it inside a custom cursor component and the cursor attracts particles. The physics code needs to know nothing about any of these.
- **How components find their world.** Prefer a DOM lookup (the nearest ancestor world element), falling back to a named world in a shared registry module for elements rendered elsewhere, such as a custom cursor. Do not depend on React context crossing Framer's linked-layer slots unless you have confirmed that it works.
- **Dragging a particle is done in the engine**, not with Framer's Drag effect, because both would write `transform` on the same element. Pin the particle to the pointer while held and release it; Verlet supplies the throw velocity.
- **The simulation does not run on the Framer canvas.** There, components render statically in their layout positions and draw faint guides showing each particle's collision circle and each force's reach.
- **Property controls should read like Framer's own:** plain titles, sensible defaults, units, and controls hidden when they do not apply.
- **Expose events** (on collide, on settle) as event controls so designers can trigger variants.

You cannot run code inside Framer from here. Check every Framer API you use against the current documentation at https://www.framer.com/developers/ before relying on it, since it changes often. In particular confirm: property control types and options, how linked layers are passed to a component, how to detect the canvas versus the live site, how npm packages are imported in Framer code files, and the layout-sizing annotations. Keep a `framer/NOTES.md` listing anything you could not verify, with the exact thing the owner should test in Framer.

## Tooling

- TypeScript in strict mode. No `any` in public types.
- Build to valid ES modules with type declarations and a correct `exports` map. Framer loads npm packages as ES modules, and coffee-physics-ts shipped output that Node could not import. Verify the built package imports cleanly in Node, and lint the package metadata with a tool such as publint.
- Vitest for tests. Keep the toolchain minimal; justify anything beyond a bundler, the test runner, a formatter and the tools listed below.
- **Already in place:** pnpm (the version is pinned exactly in `package.json` because Corepack rejects a range), Prettier with the owner's `.prettierrc`, and Husky with lint-staged. The pre-commit hook currently runs only `pnpm exec lint-staged`, which formats staged files with Prettier. Use `pnpm exec`, not `npx`: npm refuses to run in this repo because `package.json` names pnpm as the package manager.
- **ESLint is wanted.** Add it with a TypeScript-aware config. It is a natural home for the import-boundary check described under "Ownership and licensing".
- **Finish the pre-commit hook** in the same commit that adds TypeScript and Vitest:
  - Add `typecheck` and `test` scripts to `package.json`, replacing the placeholder `test` script.
  - Make `.husky/pre-commit` run `pnpm typecheck`, then `pnpm test`, then `pnpm exec lint-staged`.
  - Add this rule to `.lintstagedrc`, ahead of the existing `"*"` rule: `"*.{js,jsx,ts,tsx}": ["eslint --fix", "prettier --write"]`.
- Licensing as described under "Ownership and licensing". Do not publish to npm or change the repo's visibility; the owner will do both.

## Tests

Test behaviour through the public API. At minimum:

- The same inputs and timesteps always produce identical results.
- Particles created at the same position separate without NaN.
- Overlapping particles end up no longer overlapping; mass affects how the correction is shared.
- Fixed particles never move.
- A particle with collisions turned off is ignored, and adding or removing particles mid-simulation misses no pairs.
- A tethered particle returns to its origin.
- Bounce and wrap keep particles within bounds.
- The timestep helper clamps a very large gap (a tab hidden for a minute) and does not fast-forward afterwards.
- Mounting and unmounting React components leaves no running loops or listeners, including under StrictMode.

## Demo

The Vite demo is how you and the owner check the feel. Include scenes for: attraction with collisions, a pointer repeller, tethered elements that spring back, draggable and throwable particles, a Force riding on a CSS-animated element to prove the "reads its own position" design, and a world that adopts mixed children (text of different lengths, cards, a link, one explicitly configured particle) to prove the attachment primitive and automatic radius. Add a simple particle count and frame-time readout.

## Out of scope

A Framer code override for attaching physics to a layer in place, rotation, rectangle or polygon collision, friction and restitution models, canvas or WebGL rendering, and thousands of particles. Mention these in the README as known limits.

## How to work

1. Reply with your plan, proposed file layout, the public API as TypeScript signatures, and questions. Wait for agreement.
2. Build in this order, committing at each stage with tests passing: core engine, timestep helper, React bindings and demo, Framer components, README.
3. Run the tests and the build before each commit. Open the demo and look at it; do not report a stage as done on the strength of tests alone.
4. If a decision in this brief turns out to be wrong once you are in the code, say so and propose the alternative before departing from it.
5. Finish with two READMEs, because the two halves will be published separately. The root README covers: what it is, a quick start for React, the API reference, limits, and credits. It should not describe the Framer components beyond one line saying they exist. `framer/README.md` is a setup guide written for a designer: how to add the components, how to connect layers, where the source layer should live, what each control does, and that layers collide as circles.
