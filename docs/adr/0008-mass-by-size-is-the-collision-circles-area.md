# Mass by size is the collision circle's area, measured against a 50px radius

A particle given a density, rather than a mass, has `mass = density × (radius / 50)²`, where `radius` is its collision radius in World pixels, at least 1px. So density 1 is mass 1 for a 100px circle, and a particle given a density weighs the same as one given a mass whenever it is that size.

We chose this because mass only matters where particles meet: every force is multiplied by the particle's own mass and the Step divides it out again, so mass changes nothing about how a particle moves alone. Where particles meet, they meet as their collision circles, so the circle's area is what the mass follows, whatever the element's box. The 50px reference is what lets particles given a mass and particles given a density share a World sensibly; without it, a 40px circle at density 1 would weigh 1600 beside particles of mass 1.

## Consequences

- Changing the formula or the reference later quietly changes the mass of every particle given a density.
- A manual radius changes a particle's mass, as it changes the circle it collides as; a long thin element weighs as much as a circle across its longer side.
- Scale counts: an element drawn at half scale (ADR 0007) has a quarter of the mass.
- Mass follows every remeasure, so a resize mid-collision changes the share straight away. The share stays between 0 and 1, so this is stable.
- The 1px floor means an element's size never makes a particle fixed: one measured at 0×0 still has a little mass. A density of zero or less does, as a mass of zero or less does; Framer's Density control starts at 0.1, so only React code can give one.
- Squared sizes give large ratios (20px beside 300px is about 1:225), so a small particle is pushed almost entirely by a large one.

## Considered options

- **The element's box area.** Rejected: the engine never sees the box, only the circle, so a long thin bar would weigh less than the circle it collides as.
- **Unnormalised area.** Rejected: masses in the thousands next to particles of mass 1 make mixing the two meaningless.
- **Linear in radius**, as the demo scenes faked it with `size / 32`. Rejected: area is what reads as physical.
- **A gentler power, 1.5.** Tried against 2 before this shipped, while changing it was still free: in the demo's Throwing and Falling scenes, and in the Framer scratch project's "Mass by Size Test" (`/mass-by-size`), with layers from 30 to 150px. By eye the two were hard to tell apart, so the maintainer kept 2 on 29 November 2026, as the circle's area is the more physical choice. Changing it now changes the mass of every particle given a density. The power is a named constant beside the 50px reference, not a setting: a designer would get a number with no intuitive meaning, and density already makes one particle lighter.
