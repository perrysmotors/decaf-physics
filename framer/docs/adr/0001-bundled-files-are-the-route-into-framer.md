# Generated, bundled files are the route into Framer

The source files in `framer/` import the engine by package name (`decaf-physics`, `decaf-physics/react`), but the files that go into Framer are generated from them: one shared file containing the engine and bindings, and the component files importing it as a local code file.

We chose this because imports by package name failed to load when tested in a Framer project (November 2026: `nanoid`, `nanoid/non-secure` and `zustand/vanilla`, written through Framer's API), Framer documents npm imports as experimental, and the Marketplace review guide asks for dependencies to be bundled with the component. Importing by package name in the source keeps `framer/` a true outside consumer of the public package, so any gap in the public API shows up here first.

If Framer's npm support becomes dependable, the generated shared file can be dropped and the source files pasted in as they are.
