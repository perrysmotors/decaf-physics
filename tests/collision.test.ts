import { collide, createParticle, createWorld, step } from "decaf-physics";
import type { Particle, ParticleOptions } from "decaf-physics";
import { expect, test } from "vitest";

const dt = 1 / 60;

function worldWith(...options: ParticleOptions[]) {
  const world = createWorld();
  const particles = options.map((option) => createParticle(option));
  world.particles.push(...particles);
  return { world, particles };
}

function gap(a: Particle, b: Particle) {
  return Math.hypot(b.x - a.x, b.y - a.y) - a.radius - b.radius;
}

test("overlapping particles push apart gradually, not in one jump", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10 },
    { x: 12, y: 0, radius: 10 },
  );
  const [a, b] = particles as [Particle, Particle];
  world.constraints.push(collide());

  // 8 px of overlap to begin with.
  step(world, dt);
  expect(gap(a, b)).toBeLessThan(0);
  expect(gap(a, b)).toBeGreaterThan(-8);

  for (let i = 0; i < 30; i++) step(world, dt);
  expect(gap(a, b)).toBeGreaterThanOrEqual(0);
  // Pushed apart along the line between them, and nowhere else.
  expect(a.y).toBe(0);
  expect(b.y).toBe(0);
  expect(a.x).toBeLessThan(0);
  expect(b.x).toBeGreaterThan(12);
});
