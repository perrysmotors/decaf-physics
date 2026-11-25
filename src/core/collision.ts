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

/**
 * Pushes overlapping particles apart, treating each one as a circle.
 */
export function collide(): Constraint {
  // How many coincident pairs this Constraint has separated, which picks the
  // direction for the next. Counting keeps it deterministic without drawing
  // on the World's random numbers.
  let coincident = 0;

  function separate(a: Particle, b: Particle): void {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const reach = a.radius + b.radius;
    let distance = Math.hypot(dx, dy);
    if (distance >= reach) return;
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
