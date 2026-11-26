import { isFixed, type Particle } from "./particle.js";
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
      if (!isFixed(particle)) keep(particle, bounds);
    }
  };
}

/**
 * Moves a particle that overlaps an edge back inside, radius and all. One
 * heading out through the edge is sent back the way it came, unless it was
 * already touching that edge a Step ago: then it is resting there, pressed
 * against it by gravity or a push, and it stops instead of jittering. One
 * already heading back in keeps going.
 */
function bounce(particle: Particle, bounds: Bounds): void {
  const { radius } = particle;
  bounceAlong(
    particle,
    "x",
    bounds.x + radius,
    bounds.x + bounds.width - radius,
  );
  bounceAlong(
    particle,
    "y",
    bounds.y + radius,
    bounds.y + bounds.height - radius,
  );
}

/**
 * Bounces along one axis, keeping the particle's centre from `min` to `max`.
 * Verlet keeps no velocity, so speed is set through the previous position.
 */
function bounceAlong(
  particle: Particle,
  axis: "x" | "y",
  min: number,
  max: number,
): void {
  const previous = axis === "x" ? "px" : "py";
  const position = particle[axis];
  const was = particle[previous];

  // Bounds too small for the particle: it is held at their centre.
  if (min > max) {
    particle[axis] = particle[previous] = (min + max) / 2;
    return;
  }
  if (position >= min && position <= max) return;

  const wall = position < min ? min : max;
  const moved = position - was;
  const outward = wall === min ? moved < 0 : moved > 0;
  const touching = wall === min ? was <= min : was >= max;
  particle[axis] = wall;
  if (!outward) particle[previous] = wall - moved;
  else if (touching) particle[previous] = wall;
  else particle[previous] = wall + moved;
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
