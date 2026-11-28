# An element's scale is measured with its Home

The engine works in the World element's own pixels, and an element's `translate` is in the element's own. The two differ wherever something between them is scaled: a frame with a scale around the element, or, for an element joined by name from outside its World, a World drawn at a different scale from it. So each moved element keeps a scale, how many World pixels each of its own pixels takes on screen, across and down. The `translate` it is drawn at is its particle's offset from Home divided by the scale, and a starting inline `translate` is multiplied by it before it is taken off the measured box.

The scale is measured whenever Home is, and never more often: on joining, on a relayout, and on the per-frame look at an element outside its World, which reads its layout anyway. An element inside its World costs nothing more on each frame.

We chose this because the scale is found from the same reading as Home and the automatic radius (the element's box on screen and its offset size), and is out of date in exactly the cases they are. Keeping the three together means an element is drawn consistently with its Home: a scale on its own, fresher than the Home it is drawn from, would not put it in the right place.

## Consequences

- A frame's scale effect (an appear, hover or loop that scales a frame around particles) that changes the scale while the World runs leaves those elements drawn off their particles until the next relayout, as it already leaves their Home and automatic radius out of date. A fixed scale on the frame is right from the start.
- An element outside its World takes a new scale on the next frame its World's loop runs, as it does a new Home.
- A scale within a pixel of 1 is taken as 1, as measurement already does, so for a small element a scale just short of 1 is missed and it is drawn a little off its particle.
- A rotation or skew on a frame between the element and its World is not allowed for: the `translate` would need turning too.
- The scale is read from the element's box on screen with its own transform undone, so its own `rotate` and `scale` properties must be undone with its `transform`, or a `scale: 2` on it would be taken for a frame scale of 2. ADR 0006 now counts them as part of its own transform.

## Considered options

- **Read every element's layout on every frame.** Rejected: it costs a layout read per element per frame, which an element inside its World does not pay now, and the elements on a page with several Worlds add up. A loop effect never stops changing, so it would never stop.
- **Measure only the scale on every frame.** Rejected: it costs much the same read, and it would still leave Home and the automatic radius out of date while a frame's scale effect plays, so the element would still be drawn off where it belongs, only differently.
