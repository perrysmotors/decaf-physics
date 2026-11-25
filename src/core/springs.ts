import type { Particle } from "./particle.js";
import type { Constraint } from "./world.js";

export type SpringOptions = {
  /** The distance apart the spring pulls towards. Defaults to the distance when made. */
  length?: number;
  /**
   * How quickly the spring corrects its length. Each second it closes all but
   * about e^-stiffness of the gap, whatever the timestep. Zero is slack.
   * Defaults to 10.
   */
  stiffness?: number;
};

/**
 * Pulls two particles towards `length` apart, sharing the correction by mass.
 * Fixed particles never move.
 *
 * The options object is read on every Step, so change it to retune the spring.
 */
export function spring(
  a: Particle,
  b: Particle,
  options: SpringOptions = {},
): Constraint {
  const initialLength = Math.hypot(b.x - a.x, b.y - a.y);
  return (_world, dt) => {
    const length = options.length ?? initialLength;
    const amount = correction(options.stiffness, dt);
    const weightA = weight(a);
    const weightB = weight(b);
    const totalWeight = weightA + weightB;
    if (amount === 0 || totalWeight === 0) return;

    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    // Coincident ends have no direction between them, so pick one that is
    // always the same, keeping results deterministic and free of NaN.
    if (distance > 0) {
      dx /= distance;
      dy /= distance;
    } else {
      dx = 1;
      dy = 0;
    }

    const gap = (distance - length) * amount;
    a.x += dx * gap * (weightA / totalWeight);
    a.y += dy * gap * (weightA / totalWeight);
    b.x -= dx * gap * (weightB / totalWeight);
    b.y -= dy * gap * (weightB / totalWeight);
  };
}

export type TetherOptions = {
  /** As for a spring: how quickly the particle is pulled home. Zero is off. */
  stiffness?: number;
};

/**
 * A spring of no length between a particle and its Home, so it returns after
 * being pushed. A fixed particle is never moved.
 *
 * The home and options objects are read on every Step, so move the home to
 * move where the particle returns to.
 */
export function tether(
  particle: Particle,
  home: { x: number; y: number },
  options: TetherOptions = {},
): Constraint {
  return (_world, dt) => {
    if (particle.fixed) return;
    const amount = correction(options.stiffness, dt);
    particle.x += (home.x - particle.x) * amount;
    particle.y += (home.y - particle.y) * amount;
  };
}

/** The fraction of the gap to close this Step. */
function correction(stiffness = 10, dt: number): number {
  return stiffness > 0 ? 1 - Math.exp(-stiffness * dt) : 0;
}

/**
 * How much of a shared correction a particle takes: the lighter, the more.
 * Fixed particles, and those without mass, as in integration, take none.
 */
function weight(particle: Particle): number {
  return !particle.fixed && particle.mass > 0 ? 1 / particle.mass : 0;
}
