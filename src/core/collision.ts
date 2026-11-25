import type { Particle } from "./particle.js";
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

export type CollideOptions = {
  /**
   * Called with both particles when a pair starts touching: once per contact,
   * not on every Step they stay in contact.
   */
  onCollide?: (a: Particle, b: Particle) => void;
};

/**
 * Pushes overlapping particles apart, treating each one as a circle. The
 * correction is shared by mass and spread over a few Steps; fixed particles
 * never move, and particles with `collides` off are left out.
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

  function touch(a: Particle, b: Particle): void {
    const startedTouching = touched.get(a)?.get(b) !== steps - 1;
    // Stamped both ways round, since pairs may be visited in either order.
    stamp(a, b);
    stamp(b, a);
    if (startedTouching) options.onCollide?.(a, b);
  }

  function separate(a: Particle, b: Particle): void {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const reach = a.radius + b.radius;
    let distance = Math.hypot(dx, dy);
    if (distance >= reach) return;
    touch(a, b);
    if (a.fixed && b.fixed) return;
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

  // The particles taking part this Step. Kept between Steps so it is refilled,
  // not reallocated.
  const colliding: Particle[] = [];

  return (world) => {
    steps++;
    // Read fresh every Step, so particles can be added, removed or opted out
    // at any time.
    colliding.length = 0;
    for (const particle of world.particles) {
      if (particle.collides) colliding.push(particle);
    }
    forEachPair(colliding, separate);
  };
}

/**
 * Calls `visit` once for every pair that might be touching. This tries every
 * pair, which is fine for a few hundred particles. A spatial grid could
 * replace it, visiting only neighbours, without anything else changing.
 */
function forEachPair(
  particles: readonly Particle[],
  visit: (a: Particle, b: Particle) => void,
): void {
  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      visit(particles[i]!, particles[j]!);
    }
  }
}

/**
 * The share of a correction that `a` takes, from 0 to 1; `b` takes the rest.
 * The lighter particle moves further, and a fixed one leaves it all to the
 * other. Two weightless particles share it evenly.
 */
function shareOf(a: Particle, b: Particle): number {
  if (a.fixed) return 0;
  if (b.fixed) return 1;
  const total = a.mass + b.mass;
  return total > 0 ? b.mass / total : 0.5;
}
