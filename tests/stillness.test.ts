import * as engine from "decaf-physics";
import { createParticle, createWorld, isStill, step } from "decaf-physics";
import { expect, test } from "vitest";

test("a World whose particles are not moving is still", () => {
  const world = createWorld();
  world.particles.push(createParticle({ x: 1 }), createParticle({ x: 2 }));
  step(world, 1 / 60);

  expect(isStill(world, 0.1)).toBe(true);
});

test("an empty World is still", () => {
  expect(isStill(createWorld(), 0.1)).toBe(true);
});

test("one particle moving at the threshold or faster means the World is not still", () => {
  const world = createWorld();
  const resting = createParticle({ x: 0 });
  const moving = createParticle({ x: 10 });
  world.particles.push(resting, moving);

  // Moving 0.05 px in the last Step: slower than 0.1, so still.
  moving.px = 9.95;
  expect(isStill(world, 0.1)).toBe(true);

  // Moving 0.06 across and 0.08 down: 0.1 px in all, which is not slower.
  moving.px = 10 - 0.06;
  moving.py = -0.08;
  expect(isStill(world, 0.1)).toBe(false);
  expect(isStill(world, 0.11)).toBe(true);
});

test("fixed particles are ignored", () => {
  const world = createWorld();
  // A fixed particle its owner has just moved, as a drag would.
  const held = createParticle({ x: 50, fixed: true });
  held.px = 0;
  world.particles.push(held, createParticle());

  expect(isStill(world, 0.1)).toBe(true);
});

test("a World settles under drag", () => {
  const world = createWorld({ drag: 4 });
  const particle = createParticle();
  particle.px = -5;
  world.particles.push(particle);

  step(world, 1 / 60);
  expect(isStill(world, 0.01)).toBe(false);

  for (let i = 0; i < 300; i++) step(world, 1 / 60);
  expect(isStill(world, 0.01)).toBe(true);
});

test("there is no separate constant-force factory", () => {
  const names = Object.keys(engine).filter((name) => /constant/i.test(name));
  expect(names).toEqual([]);
});
