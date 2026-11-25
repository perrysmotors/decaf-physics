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

test("mass decides how the correction is shared", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, mass: 3 },
    { x: 12, y: 0, radius: 10, mass: 1 },
  );
  const [heavy, light] = particles as [Particle, Particle];
  world.constraints.push(collide());

  step(world, dt);

  // Three times the mass, a third of the distance.
  expect(heavy.x).toBeLessThan(0);
  expect(light.x - 12).toBeCloseTo(-heavy.x * 3, 10);
});

test("a fixed particle never moves and the other takes the whole correction", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, fixed: true },
    { x: 12, y: 0, radius: 10, mass: 1 },
    // Even far heavier than what it is fixed against.
    { x: -12, y: 0, radius: 10, mass: 1000 },
  );
  const [fixed, light, heavy] = particles as [Particle, Particle, Particle];
  world.constraints.push(collide());

  step(world, dt);
  const lightMoved = light.x - 12;
  const heavyMoved = heavy.x + 12;
  expect(lightMoved).toBeGreaterThan(0);
  expect(heavyMoved).toBeCloseTo(-lightMoved, 10);

  for (let i = 0; i < 60; i++) step(world, dt);
  expect(fixed.x).toBe(0);
  expect(fixed.y).toBe(0);
  expect(gap(fixed, light)).toBeGreaterThanOrEqual(0);
  expect(gap(fixed, heavy)).toBeGreaterThanOrEqual(0);
});

test("two fixed particles that overlap both stay put", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, fixed: true },
    { x: 5, y: 0, radius: 10, fixed: true },
  );
  world.constraints.push(collide());

  step(world, dt);

  expect(particles.map(({ x, y }) => [x, y])).toEqual([
    [0, 0],
    [5, 0],
  ]);
});

test("particles at exactly the same position separate the same way every time, with no NaN", () => {
  const run = () => {
    const { world, particles } = worldWith(
      { x: 50, y: 50, radius: 10 },
      { x: 50, y: 50, radius: 10 },
      { x: 50, y: 50, radius: 10 },
    );
    world.constraints.push(collide());
    for (let i = 0; i < 60; i++) step(world, dt);
    return particles;
  };

  const particles = run();
  const [a, b, c] = particles as [Particle, Particle, Particle];
  expect(particles.flatMap(({ x, y }) => [x, y]).every(Number.isFinite)).toBe(
    true,
  );
  expect(gap(a, b)).toBeGreaterThanOrEqual(0);
  expect(gap(a, c)).toBeGreaterThanOrEqual(0);
  expect(gap(b, c)).toBeGreaterThanOrEqual(0);
  expect(run().map(({ x, y }) => [x, y])).toEqual(
    particles.map(({ x, y }) => [x, y]),
  );
});

test("zero mass and zero radius produce finite numbers", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, mass: 0 },
    { x: 5, y: 0, radius: 10, mass: 0 },
    { x: 5, y: 0, radius: 10, mass: 1 },
    { x: 3, y: 3, radius: 0 },
    { x: 3, y: 3, radius: 0, mass: 0 },
    { x: 0, y: 0, radius: 0, mass: 0 },
  );
  world.constraints.push(collide());

  for (let i = 0; i < 60; i++) step(world, dt);

  expect(particles.flatMap(({ x, y }) => [x, y]).every(Number.isFinite)).toBe(
    true,
  );
});
