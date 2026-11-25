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

  const push = (reach - distance) * STIFFNESS;
  const nx = dx / distance;
  const ny = dy / distance;
  a.x -= nx * push * 0.5;
  a.y -= ny * push * 0.5;
  b.x += nx * push * 0.5;
  b.y += ny * push * 0.5;
}
