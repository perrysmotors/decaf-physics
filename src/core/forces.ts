import type { Force } from "./world.js";

/**
 * Accelerates every particle by `vector`, in px/s². Heavy and light particles
 * fall alike, as they do under real gravity.
 *
 * The vector is read on every Step, so change it to change gravity.
 */
export function gravity(vector: { x: number; y: number }): Force {
  return (world) => {
    for (const particle of world.particles) {
      particle.fx += vector.x * particle.mass;
      particle.fy += vector.y * particle.mass;
    }
  };
}
