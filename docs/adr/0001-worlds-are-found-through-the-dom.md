# Worlds are found through the DOM, not React context

A particle or attractor finds its world by looking for the nearest ancestor world element, falling back to a world registered by name for elements rendered elsewhere on the page. The React layer provides no context and no hooks for this.

We chose it so that there is one lookup that behaves the same in plain React, inside Framer's connected-layer slots, and in a future Framer code override, and so that attaching an element is a plain function any of them can call. The cost is that the React layer looks unidiomatic: a reader will expect a `WorldContext` and should not add one.
