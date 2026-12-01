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

/** A particle hitting an edge of the bounds and being sent back. */
export type Bounce = {
  /** How fast it was heading towards the edge, in px/s. */
  speed: number;
  /** The edge it hit. */
  edge: "top" | "right" | "bottom" | "left";
};

export type EdgesOptions = {
  /**
   * Called when a particle hits an edge and is sent back: once per hit, never
   * while it rests against the edge. A corner hit is reported once, for the
   * edge it was heading towards faster. Nothing bounces in wrap mode.
   */
  onBounce?: (particle: Particle, bounce: Bounce) => void;
};

/**
 * Keeps particles to `bounds`. Fixed particles are left alone.
 *
 * The bounds object and the options are read on every Step, so change the
 * bounds when the World resizes, and swap the callback at any time.
 */
export function edges(
  bounds: Bounds,
  mode: EdgeMode,
  options: EdgesOptions = {},
): Constraint {
  return (world, dt) => {
    for (const particle of world.particles) {
      if (isFixed(particle)) continue;
      if (mode === "wrap") {
        wrap(particle, bounds);
        continue;
      }
      const sentBack = bounce(particle, bounds);
      if (sentBack) {
        options.onBounce?.(particle, {
          speed: sentBack.distance / dt,
          edge: sentBack.edge,
        });
      }
    }
  };
}

/** How far a particle moved towards the edge it bounced off, that Step. */
type SentBack = { distance: number; edge: Bounce["edge"] };

/**
 * Moves a particle that overlaps an edge back inside, radius and all. One
 * heading out through the edge is sent back the way it came, unless it was
 * already touching that edge a Step ago: then it is resting there, pressed
 * against it by gravity or a push, and it stops instead of jittering. One
 * already heading back in keeps going.
 *
 * Returns how it was sent back, if it was: on a corner, along the axis it was
 * moving faster on.
 */
function bounce(particle: Particle, bounds: Bounds): SentBack | undefined {
  const { radius } = particle;
  const across = bounceAlong(
    particle,
    "x",
    bounds.x + radius,
    bounds.x + bounds.width - radius,
  );
  const down = bounceAlong(
    particle,
    "y",
    bounds.y + radius,
    bounds.y + bounds.height - radius,
  );
  const sentBackX =
    across === undefined ? undefined : sentBackOf(across, "left", "right");
  const sentBackY =
    down === undefined ? undefined : sentBackOf(down, "top", "bottom");
  if (!sentBackX || !sentBackY) return sentBackX ?? sentBackY;
  return sentBackY.distance > sentBackX.distance ? sentBackY : sentBackX;
}

/** A signed distance moved along one axis, towards edge `low` or `high`. */
function sentBackOf(
  moved: number,
  low: Bounce["edge"],
  high: Bounce["edge"],
): SentBack {
  return { distance: Math.abs(moved), edge: moved < 0 ? low : high };
}

/**
 * Bounces along one axis, keeping the particle's centre from `min` to `max`.
 * Verlet keeps no velocity, so speed is set through the previous position.
 *
 * Returns how far it moved that Step, signed, when it was sent back.
 */
function bounceAlong(
  particle: Particle,
  axis: "x" | "y",
  min: number,
  max: number,
): number | undefined {
  const previous = axis === "x" ? "px" : "py";
  const position = particle[axis];
  const was = particle[previous];

  // Bounds too small for the particle: it is held at their centre.
  if (min > max) {
    particle[axis] = particle[previous] = (min + max) / 2;
    return undefined;
  }
  if (position >= min && position <= max) return undefined;

  const wall = position < min ? min : max;
  const moved = position - was;
  const outward = wall === min ? moved < 0 : moved > 0;
  const touching = wall === min ? was <= min : was >= max;
  particle[axis] = wall;
  if (!outward) particle[previous] = wall - moved;
  else if (touching) particle[previous] = wall;
  else {
    particle[previous] = wall + moved;
    return moved;
  }
  return undefined;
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
