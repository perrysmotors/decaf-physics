import { isFixed, shareOf, type Particle } from "./particle.js";
import type { Constraint } from "./world.js";

/**
 * The share of the remaining overlap corrected each Step. Less than all of it,
 * so overlapping particles spread apart over a few Steps instead of popping.
 */
const STIFFNESS = 0.25;

/**
 * The turn between one coincident pair's direction of separation and the
 * next. The golden angle spreads a stack of particles at one spot evenly
 * outwards instead of lining them up.
 */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Two particles starting to touch. */
export type Collision = {
  /**
   * The closing speed, in px/s: how fast the pair were approaching each other
   * along the line between their centres as they started touching. Never
   * negative: a pair that wasn't approaching, or that is coincident, reports 0.
   */
  speed: number;
};

export type CollideOptions = {
  /**
   * Called with both particles when a pair starts touching: once per contact,
   * not on every Step they stay in contact.
   */
  onCollide?: (a: Particle, b: Particle, collision: Collision) => void;
};

/**
 * Pushes overlapping particles apart, treating each one as a circle. The
 * correction is shared by mass and spread over a few Steps; fixed particles
 * never move, and particles with `collides` off are left out.
 *
 * Tuned for the default 1/60 s Step. Verlet turns the push into speed, and how
 * much depends on the Step length, so collide plays out differently at other
 * lengths (ADR 0004).
 *
 * The options are read on every Step, so the callback can be swapped at any
 * time.
 */
export function collide(options: CollideOptions = {}): Constraint {
  // How many coincident pairs this Constraint has separated, which picks the
  // direction for the next. Counting keeps it deterministic without drawing
  // on the World's random numbers.
  let coincident = 0;

  // Steps are counted so each touching pair can be stamped with the last Step
  // it touched on. A pair touching now that was not touching on the Step
  // before has just started, which is a Collision. A pair whose particles were
  // removed or opted out simply misses a stamp, so nothing needs tidying up,
  // and the weak maps let go of particles that are gone for good.
  let steps = 0;
  const touched = new WeakMap<Particle, WeakMap<Particle, number>>();

  function stamp(a: Particle, b: Particle): void {
    let stamps = touched.get(a);
    if (!stamps) touched.set(a, (stamps = new WeakMap()));
    stamps.set(b, steps);
  }

  // The particles taking part this Step, and the velocity, in px/s, each
  // moved at this Step before any were pushed apart. Closing speeds are
  // measured from that, so one pair's push can't count towards another's.
  // Kept between Steps so they are refilled, not reallocated.
  const colliding: Particle[] = [];
  const velocityX: number[] = [];
  const velocityY: number[] = [];

  /**
   * How fast the particles at `i` and `j` were approaching each other along
   * the line between their centres, in px/s. 0 when they were not
   * approaching, or are coincident and so have no line between them.
   */
  function closingSpeed(i: number, j: number): number {
    const a = colliding[i]!;
    const b = colliding[j]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    if (distance === 0) return 0;
    // How fast b moved relative to a this Step, along the line from a to b.
    // Approaching makes it negative.
    const along =
      ((velocityX[j]! - velocityX[i]!) * dx +
        (velocityY[j]! - velocityY[i]!) * dy) /
      distance;
    return Math.max(0, -along);
  }

  function touch(i: number, j: number): void {
    const a = colliding[i]!;
    const b = colliding[j]!;
    const startedTouching = touched.get(a)?.get(b) !== steps - 1;
    // Stamped both ways round, since pairs may be visited in either order.
    stamp(a, b);
    stamp(b, a);
    if (startedTouching) {
      options.onCollide?.(a, b, { speed: closingSpeed(i, j) });
    }
  }

  function separate(i: number, j: number): void {
    const a = colliding[i]!;
    const b = colliding[j]!;
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const reach = a.radius + b.radius;
    let distance = Math.hypot(dx, dy);
    if (distance >= reach) return;
    touch(i, j);
    if (isFixed(a) && isFixed(b)) return;
    const push = (reach - distance) * STIFFNESS;

    if (distance === 0) {
      const angle = GOLDEN_ANGLE * coincident++;
      dx = Math.cos(angle);
      dy = Math.sin(angle);
      distance = 1;
    }

    const shareA = shareOf(a, b);
    const shareB = 1 - shareA;
    const nx = dx / distance;
    const ny = dy / distance;
    a.x -= nx * push * shareA;
    a.y -= ny * push * shareA;
    b.x += nx * push * shareB;
    b.y += ny * push * shareB;
  }

  return (world, stepLength) => {
    steps++;
    // Read fresh every Step, so particles can be added, removed or opted out
    // at any time.
    colliding.length = 0;
    velocityX.length = 0;
    velocityY.length = 0;
    for (const particle of world.particles) {
      if (!particle.collides) continue;
      colliding.push(particle);
      velocityX.push((particle.x - particle.px) / stepLength);
      velocityY.push((particle.y - particle.py) / stepLength);
    }
    forEachPair(colliding.length, separate);
  };
}

/**
 * Calls `visit` once for every pair, by index, out of `count` particles that
 * might be touching. This tries every pair, which is fine for a few hundred
 * particles. A spatial grid could replace it, visiting only neighbours,
 * without anything else changing.
 */
function forEachPair(
  count: number,
  visit: (i: number, j: number) => void,
): void {
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) visit(i, j);
  }
}
