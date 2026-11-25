import {
  createParticle,
  createWorld,
  edges,
  gravity,
  isStill,
  step,
} from "decaf-physics";
import { expect, test } from "vitest";

test("bounce keeps every particle within bounds, accounting for its radius", () => {
  const bounds = { x: 0, y: 0, width: 200, height: 100 };
  const world = createWorld();
  // Particles thrown hard in every direction, some starting outside.
  const throws: [number, number, number, number][] = [
    [50, 50, -30, 0],
    [150, 50, 40, 0],
    [100, 20, 0, -25],
    [100, 80, 0, 35],
    [-40, 130, -10, 10],
    [10, 10, -20, -20],
  ];
  for (const [x, y, vx, vy] of throws) {
    const particle = createParticle({ x, y, radius: 10 });
    particle.px = x - vx;
    particle.py = y - vy;
    world.particles.push(particle);
  }
  world.constraints.push(edges(bounds, "bounce"));

  for (let i = 0; i < 300; i++) {
    step(world, 1 / 60);
    for (const { x, y } of world.particles) {
      expect(x).toBeGreaterThanOrEqual(10);
      expect(x).toBeLessThanOrEqual(190);
      expect(y).toBeGreaterThanOrEqual(10);
      expect(y).toBeLessThanOrEqual(90);
    }
  }
});

test("a bouncing particle turns back from the edge it hits", () => {
  const world = createWorld();
  const particle = createParticle({ x: 85, y: 50, radius: 10 });
  particle.px = 75; // moving 10 px per Step to the right
  world.particles.push(particle);
  world.constraints.push(
    edges({ x: 0, y: 0, width: 100, height: 100 }, "bounce"),
  );

  step(world, 1 / 60);
  expect(particle.x).toBe(90);
  step(world, 1 / 60);
  expect(particle.x).toBeLessThan(90);
});

test("bounce leaves a particle that is already moving back inside on its way", () => {
  const world = createWorld();
  // Overlapping the left edge, but moving 3 px per Step to the right.
  const particle = createParticle({ x: -5, y: 50, radius: 10 });
  particle.px = -8;
  world.particles.push(particle);
  world.constraints.push(
    edges({ x: 0, y: 0, width: 100, height: 100 }, "bounce"),
  );

  step(world, 1 / 60);
  expect(particle.x).toBe(10);
  expect(particle.x - particle.px).toBe(3);
});

test("a particle resting on a bouncing edge under gravity is still", () => {
  const world = createWorld({ drag: 1 });
  const particle = createParticle({ x: 50, y: 50, radius: 10 });
  world.particles.push(particle);
  world.forces.push(gravity({ x: 0, y: 2000 }));
  world.constraints.push(
    edges({ x: 0, y: 0, width: 100, height: 100 }, "bounce"),
  );

  for (let i = 0; i < 600; i++) step(world, 1 / 60);

  expect(particle.y).toBe(90);
  expect(isStill(world, 0.001)).toBe(true);
});

test("wrap teleports a particle to the opposite side once it is fully outside", () => {
  const world = createWorld();
  const particle = createParticle({ x: 105, y: 50, radius: 10 });
  particle.px = 101; // moving 4 px per Step to the right
  world.particles.push(particle);
  world.constraints.push(
    edges({ x: 0, y: 0, width: 100, height: 100 }, "wrap"),
  );

  // Partly outside: it stays where it is.
  step(world, 1 / 60);
  expect(particle.x).toBe(109);
  // 3 px past fully outside the right edge: it comes in from the left, still
  // moving right at the same speed, carrying those 3 px with it.
  step(world, 1 / 60);
  expect(particle.x).toBe(-7);
  expect(particle.x - particle.px).toBe(4);
  expect(particle.y).toBe(50);
});

test("wrap works across the top and bottom too", () => {
  const world = createWorld();
  const particle = createParticle({ x: 50, y: -8, radius: 5 });
  particle.py = -4; // moving 4 px per Step upwards
  world.particles.push(particle);
  world.constraints.push(
    edges({ x: 0, y: 0, width: 100, height: 100 }, "wrap"),
  );

  step(world, 1 / 60);
  expect(particle.y).toBe(98);
  expect(particle.y - particle.py).toBe(-4);
});

test("the bounds object is read live on every Step", () => {
  const bounds = { x: 0, y: 0, width: 100, height: 100 };
  const world = createWorld();
  const particle = createParticle({ x: 80, y: 50, radius: 10 });
  world.particles.push(particle);
  world.constraints.push(edges(bounds, "bounce"));

  step(world, 1 / 60);
  expect(particle.x).toBe(80);

  // The World shrinks: the particle is pushed in with it.
  bounds.width = 50;
  step(world, 1 / 60);
  expect(particle.x).toBe(40);
});

test("edges never move a fixed particle", () => {
  for (const mode of ["bounce", "wrap"] as const) {
    const world = createWorld();
    const fixed = createParticle({ x: 500, y: -300, radius: 10, fixed: true });
    world.particles.push(fixed);
    world.forces.push(gravity({ x: 0, y: 100 }));
    world.constraints.push(
      edges({ x: 0, y: 0, width: 100, height: 100 }, mode),
    );

    for (let i = 0; i < 10; i++) step(world, 1 / 60);

    expect(fixed.x).toBe(500);
    expect(fixed.y).toBe(-300);
  }
});

test("a particle larger than the bounds is kept at their centre", () => {
  const world = createWorld();
  const particle = createParticle({ x: 0, y: 0, radius: 80 });
  world.particles.push(particle);
  world.constraints.push(
    edges({ x: 10, y: 20, width: 100, height: 60 }, "bounce"),
  );

  step(world, 1 / 60);

  expect(particle.x).toBe(60);
  expect(particle.y).toBe(50);
});
