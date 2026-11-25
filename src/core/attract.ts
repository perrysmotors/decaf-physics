import type { Force } from "./world.js";

export type AttractOptions = {
  /**
   * The pull at the target itself, in px/s². Negative pushes away instead.
   * Like gravity, it accelerates heavy and light particles alike.
   */
  strength: number;
  /** How far the pull reaches, in px. It fades linearly to nothing here. */
  radius: number;
};

/**
 * Pulls every particle towards `target`: strongest at the target, fading
 * linearly to zero at `radius`, and nothing beyond.
 *
 * The target and options are read on every Step, so move the target or change
 * the strength by changing the objects.
 */
export function attract(
  target: { x: number; y: number },
  options: AttractOptions,
): Force {
  return (world) => {
    const { strength, radius } = options;
    if (strength === 0 || !(radius > 0)) return;

    for (const particle of world.particles) {
      const dx = target.x - particle.x;
      const dy = target.y - particle.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      // Beyond the radius there is no pull, and exactly at the target there
      // is no direction to pull in.
      if (distance >= radius || distance === 0) continue;

      const pull =
        (strength * (1 - distance / radius) * particle.mass) / distance;
      particle.fx += dx * pull;
      particle.fy += dy * pull;
    }
  };
}
