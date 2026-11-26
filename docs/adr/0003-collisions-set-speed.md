# Collisions set speed, not just position

Collide corrects each particle's previous position along with its position, so pushing an overlapping pair apart adds no speed. It sets their speed along the line between them directly instead: on a Collision, the speed at which they were closing is reflected and kept to a fixed share, about 0.4. Pairs that were already touching the Step before only lose their closing speed, so they rest against each other without jittering. Any overlap that remains is eased out at a time-based rate, closing about a quarter of it per Step at 1/60 s.

We chose this so that collide plays out the same whatever the Step length, as edges and the springs do (ADR 0002). Closing a fixed share of the overlap each Step, the usual Verlet push, turns the correction into speed, and how much speed depends on the Step length: an overlapping pair flew apart four times as fast at 1/240 s. Scaling that share with the Step length was tried and fails: each scaling fixes the pair that starts out overlapping and breaks the exit speed of a pair that runs together. Setting speed directly is how edges already bounce, and it makes how bouncy a collision is a number we choose rather than a side effect of the Step length.

## Considered options

- **Document that collide is tuned for 1/60 s Steps.** Rejected: engine users can pass any Step length to `createTimestep`.
- **A share of the overlap scaled by `1 − e^(−rate·dt)` or `(60·dt)²` per Step.** Rejected: measured in #23, neither holds for both resting overlaps and moving pairs.
