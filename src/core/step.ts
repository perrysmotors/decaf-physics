import type { World } from "./world.js";

/**
 * Advances a World by `dt` seconds: Forces, then movement, then Constraints.
 *
 * The caller owns time. Nothing here reads a clock, so the same inputs and
 * timesteps always give the same results.
 */
export function step(world: World, dt: number): void {
  for (const force of world.forces) force(world, dt);
  integrate(world, dt);
  for (const constraint of world.constraints) constraint(world, dt);
}

/**
 * Verlet integration: the next position is the current one, plus the distance
 * covered last Step (less what drag takes), plus the acceleration over this
 * one.
 */
function integrate(world: World, dt: number): void {
  // The fraction of its speed a particle keeps after drag. Written this way,
  // a given drag slows the World at the same rate whatever the timestep.
  const kept = Math.exp(-world.drag * dt);

  for (const particle of world.particles) {
    // A particle without mass cannot be pushed, which avoids dividing by zero.
    const inverseMass = particle.mass > 0 ? 1 / particle.mass : 0;
    const ax = particle.fx * inverseMass;
    const ay = particle.fy * inverseMass;
    particle.fx = 0;
    particle.fy = 0;

    // A fixed particle is left exactly where its owner put it.
    if (particle.fixed) continue;

    const x = particle.x;
    const y = particle.y;
    particle.x += (x - particle.px) * kept + ax * dt * dt;
    particle.y += (y - particle.py) * kept + ay * dt * dt;
    particle.px = x;
    particle.py = y;
  }
}
