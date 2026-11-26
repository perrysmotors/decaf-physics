---
status: superseded by ADR-0004
---

# Collisions set speed, not just position

Collide never turns a correction into speed: whenever it moves a particle out of an overlap, it moves the particle's previous position by the same amount. It sets speed along the line between a pair directly instead. On a Collision, their closing speed is reflected and kept to a fixed share, 0.4. A pair already touching on the Step before only loses its closing speed, so it rests without jittering.

Overlap is handled two ways:

- **Overlap that was already there**, such as from layout or a resize, eases out at a time-based rate. About a quarter goes per Step at 1/60 s, so elements spread apart over a few frames instead of popping.
- **New overlap from an impact, or from weight pressing a pair further together**, is removed straight away.

To make removing it straight away hold for a whole pile, a Step runs its Constraints four times over. Each Constraint is told which pass it is on. Collide and edges bounce only on the first pass, and later passes only correct positions. So a correction can travel down a stack and against the World's edges within one Step.

We chose this so that collide plays out the same whatever the Step length, as edges and the springs do (ADR 0002). The usual Verlet push, closing a fixed share of the overlap each Step, turns the correction into speed, and how much depends on the Step length: an overlapping pair flew apart four times as fast at 1/240 s. Setting speed directly is how edges already bounce, and it makes how bouncy a collision is a number we choose. But taking the push's speed away also takes away what held piles up. Measured in #23, every single-pass version let a stack of particles sink further than main does. Repeating the Constraints costs little, because only the first has to check every pair; later ones revisit only the pairs found touching.

## Consequences

- A Constraint takes a third argument, the pass number. A custom Constraint that ignores it runs every pass, so it should be safe to repeat.
- A pair pushed into contact on a later pass is held apart but gets no Collision until the next Step.

## Considered options

- **Document that collide is tuned for 1/60 s Steps.** Rejected: engine users can pass any Step length to `createTimestep`.
- **A share of the overlap scaled by `1 − e^(−rate·dt)` or `(60·dt)²` per Step.** Rejected: measured in #23, neither holds for both resting overlaps and moving pairs.
- **Ease all overlap out at a time-based rate, in one pass.** Rejected: in #23, piles sank more than twice as deep as on main at 1/60 s.
- **Several passes inside collide alone.** Rejected: edges runs after collide and undoes what collide does to the bottom of a stack.
- **Collide takes the World's bounds and handles the walls itself.** Rejected: it would put edges in two places.
