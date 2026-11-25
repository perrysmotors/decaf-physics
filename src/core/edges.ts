import type { Particle } from "./particle.js";
import type { Constraint } from "./world.js";

/** A rectangle in World coordinates: its top-left corner and its size. */
export type Bounds = { x: number; y: number; width: number; height: number };

/**
 * What happens to a particle at the bounds. Bounce keeps it inside and sends
 * it back the way it came; wrap lets it leave and brings it in on the
 * opposite side.
 */
export type EdgeMode = "bounce" | "wrap";

/**
 * Keeps particles to `bounds`. Fixed particles are left alone.
 *
 * The bounds object is read on every Step, so change it when the World
 * resizes.
 */
export function edges(bounds: Bounds, mode: EdgeMode): Constraint {
  const keep = mode === "bounce" ? bounce : wrap;
  return (world) => {
    for (const particle of world.particles) {
      if (!particle.fixed) keep(particle, bounds);
    }
  };
}

/**
 * Moves a particle that overlaps an edge back inside, radius and all, and
 * reverses its movement across that edge. Verlet keeps no velocity, so the
 * reversal is made by putting the previous position on the far side.
 */
function bounce(particle: Particle, bounds: Bounds): void {
  const { radius } = particle;
  const x = keepBetween(
    particle.x,
    bounds.x + radius,
    bounds.x + bounds.width - radius,
  );
  const y = keepBetween(
    particle.y,
    bounds.y + radius,
    bounds.y + bounds.height - radius,
  );
  if (x !== particle.x) {
    particle.px = x + (particle.x - particle.px);
    particle.x = x;
  }
  if (y !== particle.y) {
    particle.py = y + (particle.y - particle.py);
    particle.y = y;
  }
}

/** Clamps `value` to `min`–`max`, or centres it when the range is too small. */
function keepBetween(value: number, min: number, max: number): number {
  if (min > max) return (min + max) / 2;
  return Math.min(Math.max(value, min), max);
}

/**
 * Once a particle is fully outside one edge, moves it, and its previous
 * position with it so its movement is unchanged, to just outside the opposite
 * edge. Collisions are not checked across the seam.
 */
function wrap(particle: Particle, bounds: Bounds): void {
  const { radius } = particle;
  const across = wrapShift(particle.x, radius, bounds.x, bounds.width);
  const down = wrapShift(particle.y, radius, bounds.y, bounds.height);
  particle.x += across;
  particle.px += across;
  particle.y += down;
  particle.py += down;
}

/** How far to move along one axis: a full span plus a diameter, or nothing. */
function wrapShift(
  value: number,
  radius: number,
  start: number,
  size: number,
): number {
  const span = size + 2 * radius;
  if (value < start - radius) return span;
  if (value > start + size + radius) return -span;
  return 0;
}
