# An element's own transform is not part of its particle

A particle's Home and automatic radius come from where layout puts its element. The element's own CSS transform is undone when it is measured, all of it, whatever it is doing: an appear, hover or loop effect playing, or a fixed scale or rotation that is part of the element's look. The transform keeps playing on top of the `translate` the World writes, so the element is drawn where its transform puts it relative to its particle. Transforms on the elements it sits inside still count, as they are drawn.

Its own transform is its `transform` and its `rotate` and `scale` properties. CSS draws all three inside the `translate`, and Tailwind's `scale-*` and `rotate-*` write the two properties for the same hover and appear effects. (Added with #71. Before that only `transform` was undone, and since #71 an element's own `rotate` or `scale` would otherwise have been taken for the scale its `translate` is drawn at: see ADR 0007.)

We chose this because the two kinds of transform cannot be told apart. Framer writes a layer's fixed `scale(0.5)` inline, exactly as it writes an appear effect's `translateY(-80px)`, and both read back as a computed matrix. Undoing all of it is right for the transforms most likely to be playing when a World starts, appear effects of every kind, scale included, and it keeps the measurement independent of the moment it is taken. Before #69, an appear layer ended up drawn 80 px below the World's floor once its effect ended. A fixed scale or rotation on the moved element itself is the rarer case, and has a plain alternative: resizing the element, or giving a radius. It also matches a Particle, which measures its wrapper, where the designer's content and its transforms sit inside, untouched.

## Consequences

- An element with a fixed scale on itself collides at its laid-out size, not its drawn size, and its guide circle on the Framer canvas shows that size.
- An effect still playing when the particle moves draws the element off its particle until the effect ends. An appear effect that slides a falling layer in can draw its first bounce short of the floor.
- Measurement reads the element's computed `transform` and `transform-origin`, and its offset size, on every measure, including the per-frame look at an element outside its World.

## Considered options

- **Undo only the transform's translation, and count scale and rotation as drawn.** Rejected: a scale appear effect, playing when the World starts, would be measured mid-effect and keep that radius for good.
- **Measure as drawn, and measure again on every frame while the element's transform changes.** Rejected: an effect would be absorbed into Home, so an appear slide would no longer show, and every element would cost a style read on every frame while its effects play. A loop never stops changing.
- **Measure again once the transform stops changing, counting what is left.** Not taken for now: it would make a fixed transform count, but costs a style read per element per frame until each settles, and loops never do. Worth revisiting if fixed transforms on moved elements turn out to be common.
