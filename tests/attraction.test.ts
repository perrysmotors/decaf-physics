import { attract, createParticle, createWorld, step } from "decaf-physics";
import { expect, test } from "vitest";

/** The distance a particle starting still moves in one Step of `dt` under `attract`. */
function firstStepPull(
  distance: number,
  options: { strength: number; radius: number },
  dt = 0.1,
) {
  const world = createWorld();
  const particle = createParticle({ x: distance, y: 0 });
  world.particles.push(particle);
  world.forces.push(attract({ x: 0, y: 0 }, options));
  step(world, dt);
  return distance - particle.x;
}

test("attraction pulls a particle towards its target", () => {
  const world = createWorld();
  const particle = createParticle({ x: 30, y: 40 });
  world.particles.push(particle);
  world.forces.push(attract({ x: 0, y: 0 }, { strength: 100, radius: 100 }));

  step(world, 0.1);

  // 50 px from the target, halfway to the radius: half strength, 50 px/s²,
  // so 0.5 px in the first Step, along the line to the target (3-4-5).
  expect(particle.x).toBeCloseTo(30 - 0.3, 10);
  expect(particle.y).toBeCloseTo(40 - 0.4, 10);
});

test("the pull is strongest at the centre, fades linearly to zero at the radius, and is nothing beyond", () => {
  const options = { strength: 100, radius: 100 };
  // With dt = 0.1 s, a pull of a px/s² moves a particle starting still a/100 px.
  expect(firstStepPull(1, options)).toBeCloseTo(0.99, 10);
  expect(firstStepPull(25, options)).toBeCloseTo(0.75, 10);
  expect(firstStepPull(50, options)).toBeCloseTo(0.5, 10);
  expect(firstStepPull(75, options)).toBeCloseTo(0.25, 10);
  expect(firstStepPull(99, options)).toBeCloseTo(0.01, 10);
  expect(firstStepPull(100, options)).toBe(0);
  expect(firstStepPull(150, options)).toBe(0);
});

test("negative strength pushes particles away", () => {
  expect(firstStepPull(50, { strength: -100, radius: 100 })).toBeCloseTo(
    -0.5,
    10,
  );
  expect(firstStepPull(150, { strength: -100, radius: 100 })).toBe(0);
});

test("a particle exactly at the target produces no NaN", () => {
  const world = createWorld();
  const particle = createParticle({ x: 10, y: 20 });
  world.particles.push(particle);
  world.forces.push(attract({ x: 10, y: 20 }, { strength: 500, radius: 100 }));

  for (let i = 0; i < 10; i++) step(world, 1 / 60);

  expect(particle.x).toBe(10);
  expect(particle.y).toBe(20);
});

test("a zero radius pulls nothing and produces no NaN", () => {
  expect(firstStepPull(0, { strength: 100, radius: 0 })).toBe(0);
  expect(firstStepPull(10, { strength: 100, radius: 0 })).toBe(0);
});

test("the target, strength and radius are read live on every Step", () => {
  const world = createWorld();
  const particle = createParticle({ x: 50, y: 0 });
  world.particles.push(particle);
  const target = { x: 0, y: 0 };
  const options = { strength: 100, radius: 100 };
  world.forces.push(attract(target, options));

  // Out of reach: nothing happens.
  options.radius = 10;
  step(world, 0.1);
  expect(particle.x).toBe(50);

  // Back in reach, now pushing.
  options.radius = 100;
  options.strength = -100;
  step(world, 0.1);
  expect(particle.x).toBeCloseTo(50.5, 10);

  // Move the target to the other side: the push reverses.
  target.x = 100;
  const before = particle.x;
  step(world, 0.1);
  // It keeps its 0.5 px per Step to the right, but is now pushed left.
  expect(particle.x - before).toBeLessThan(0.5);
});
