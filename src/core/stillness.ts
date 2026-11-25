import { isFixed } from "./particle.js";
import type { World } from "./world.js";

/**
 * Whether every particle that can move is slower than `speed`, measured as
 * the distance in px it covered in the last Step. Fixed particles are left
 * out, since only their owner moves them.
 *
 * This is a snapshot: how long a World must stay still to count as settled
 * is the caller's concern.
 */
export function isStill(world: World, speed: number): boolean {
  for (const particle of world.particles) {
    if (isFixed(particle)) continue;
    const dx = particle.x - particle.px;
    const dy = particle.y - particle.py;
    if (dx * dx + dy * dy >= speed * speed) return false;
  }
  return true;
}
