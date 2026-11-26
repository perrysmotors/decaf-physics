import type { Particle } from "./particle.js";
import type { Force } from "./world.js";

export type WanderOptions = {
  /** How hard the particle is pushed, in px/s². Zero turns wander off. */
  strength: number;
};

/**
 * How quickly the heading wanders. It takes a random turn every Step, sized
 * by the square root of the Step's length, so however long the Steps are, in
 * `t` seconds it has typically turned about √t radians: one radian in a
 * second, two in four.
 */
const TURN = Math.sqrt(3);

/**
 * Makes one particle drift in a slowly turning random direction.
 *
 * Its randomness comes only from the World's seeded generator, so a World
 * with the same seed wanders the same way every time. The options are read on
 * every Step.
 */
export function wander(particle: Particle, options: WanderOptions): Force {
  // The heading is picked on the first Step, from the World it runs in.
  let heading: number | undefined;

  return (world, dt) => {
    if (options.strength === 0) return;

    if (heading === undefined) {
      heading = world.random() * 2 * Math.PI;
    } else {
      heading += (world.random() * 2 - 1) * TURN * Math.sqrt(dt);
    }

    const push = options.strength * particle.mass;
    particle.fx += Math.cos(heading) * push;
    particle.fy += Math.sin(heading) * push;
  };
}
