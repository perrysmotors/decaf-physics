# Collide is tuned for the default Step length

Collide keeps the usual Verlet push: each Step it closes a fixed quarter of each overlap by moving positions only, and Verlet turns that push into speed. So collide plays out differently at different Step lengths, unlike the Forces, springs (ADR 0002) and edges. We accept that, and tune collide for the 1/60 s Step that `createTimestep` uses by default and that the React and Framer World always uses. This replaces ADR 0003.

We chose this because, at 1/60 s, the push behaves well, and three attempts in #23 to remove the Step-length dependence each broke something the push gets right. Piles hold up and settle in about 6 s. A head-on pair leaves at 84 px/s against the 80 a fixed bounce of 0.4 would give, and a particle resting on a fixed one sinks 0.8 px. What the push gives by accident, a firm contact that also takes energy out of a pile, is what every replacement lacked:

- **Easing all overlap out at a time-based rate, in one pass:** piles sank more than twice as deep as on main.
- **Four Passes of the Constraints, with collide setting speed only on the first (ADR 0003):** piles held up but never settled, so the World would never sleep. Speed removed pair by pair on the first Pass doesn't carry down a stack, and the later Passes hold positions still. That leaves each particle with up to 113 px/s pointing into the pile while nothing moves.
- **Removing closing speed on every Pass, or moving only positions for pressed pairs:** neither settled a pile at 1/60 s. In the second, particles kept sliding along the floor, since there is no friction to stop them.

Making collide play out the same at any Step length would take what physics engines do for stacks: speed corrections on every pass, per-contact corrections carried from one Step to the next, and friction. That would make the engine a good deal larger, and it would change nothing visible in the React or Framer World, which never leaves 1/60 s.

## Consequences

- An engine user who picks another Step length gets a different collide. A pair that starts overlapping separates about 4× as fast at 1/240 s, and contacts are stiffer: a 4-particle column settles with 0.5 px of overlap at the bottom at 1/240 s, against 8 px at 1/60 s. `createTimestep`'s `step` option and the README say so.
- The collide rows in the Step-length table stay marked as known gaps, pointing here.
- A Step runs its Constraints once. There are no Passes.

## Considered options

- **Several Passes, collide sets speed (ADR 0003):** rejected, see above.
- **Remove the `step` option from `createTimestep`:** rejected. Engine users may want shorter Steps for fast or small particles, and only collide minds. The dependence is documented instead.
- **A Box2D-style contact solver, with friction:** not now. It is the likely route if Step-length independence is ever needed, and it should start as a prototype measured against overlap in a pile, time to settle, the Step-length rows, the head-on bounce and cost per Step together.
