import type { Particle } from "./particle.js";
import type { Constraint } from "./world.js";

/**
 * The share of the remaining overlap corrected each Step. Less than all of it,
 * so overlapping particles spread apart over a few Steps instead of popping.
 */
const STIFFNESS = 0.25;

/**
 * Pushes overlapping particles apart, treating each one as a circle.
 */
export function collide(): Constraint {
  return (world) => {
    const particles = world.particles;
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        separate(particles[i]!, particles[j]!);
      }
    }
  };
}

function separate(a: Particle, b: Particle): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const reach = a.radius + b.radius;
  const distance = Math.hypot(dx, dy);
  if (distance >= reach) return;

  if (a.fixed && b.fixed) return;
  const shareA = shareOf(a, b);
  const shareB = 1 - shareA;

  const push = (reach - distance) * STIFFNESS;
  const nx = dx / distance;
  const ny = dy / distance;
  a.x -= nx * push * shareA;
  a.y -= ny * push * shareA;
  b.x += nx * push * shareB;
  b.y += ny * push * shareB;
}

/**
 * The share of a correction that `a` takes, from 0 to 1; `b` takes the rest.
 * The lighter particle moves further, and a fixed one leaves it all to the
 * other.
 */
function shareOf(a: Particle, b: Particle): number {
  if (a.fixed) return 0;
  if (b.fixed) return 1;
  return b.mass / (a.mass + b.mass);
}
