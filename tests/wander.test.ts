import { createParticle, createWorld, step, wander } from "decaf-physics";
import { expect, test } from "vitest";

/** Runs one wandering particle among others and returns every position. */
function run(seed: number, steps = 300) {
  const world = createWorld({ seed, drag: 1 });
  const wanderer = createParticle({ x: 100, y: 100 });
  const bystander = createParticle({ x: 0, y: 0 });
  world.particles.push(wanderer, bystander);
  world.forces.push(wander(wanderer, { strength: 200 }));
  const path: number[][] = [];
  for (let i = 0; i < steps; i++) {
    step(world, 1 / 60);
    path.push([wanderer.x, wanderer.y]);
  }
  return { wanderer, bystander, path };
}

test("wander makes its one particle drift, leaving the others alone", () => {
  const { wanderer, bystander, path } = run(1);

  const moved = Math.hypot(wanderer.x - 100, wanderer.y - 100);
  expect(moved).toBeGreaterThan(10);
  expect(path.flat().every(Number.isFinite)).toBe(true);
  expect(bystander.x).toBe(0);
  expect(bystander.y).toBe(0);
});

test("the direction of wander turns slowly", () => {
  const { path } = run(3, 600);

  // The heading from one Step to the next changes only a little each time,
  // so the particle drifts rather than jitters.
  const headings: number[] = [];
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1]!;
    const [x1, y1] = path[i]!;
    headings.push(Math.atan2(y1! - y0!, x1! - x0!));
  }
  let largestTurn = 0;
  for (let i = 10; i < headings.length; i++) {
    let turn = Math.abs(headings[i]! - headings[i - 1]!);
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    largestTurn = Math.max(largestTurn, turn);
  }
  expect(largestTurn).toBeLessThan(0.1);

  // But over time it does turn: the path is not a straight line.
  const [x0, y0] = path[0]!;
  const [xm, ym] = path[299]!;
  const [x1, y1] = path[599]!;
  const cross = (xm! - x0!) * (y1! - y0!) - (ym! - y0!) * (x1! - x0!);
  expect(Math.abs(cross)).toBeGreaterThan(1);
});

test("wander draws only from the World's seeded generator", () => {
  const original = Math.random;
  Math.random = () => {
    throw new Error("Math.random was called");
  };
  try {
    expect(() => run(5, 10)).not.toThrow();
  } finally {
    Math.random = original;
  }
});

test("two Worlds with the same seed and inputs wander identically; different seeds differ", () => {
  expect(run(42).path).toEqual(run(42).path);
  expect(run(42).path).not.toEqual(run(43).path);
});

test("zero strength turns wander off", () => {
  const world = createWorld({ seed: 9 });
  const particle = createParticle({ x: 5, y: 5 });
  world.particles.push(particle);
  const options = { strength: 0 };
  world.forces.push(wander(particle, options));

  for (let i = 0; i < 30; i++) step(world, 1 / 60);
  expect(particle.x).toBe(5);
  expect(particle.y).toBe(5);

  // The strength is read live: turning it up starts the wander.
  options.strength = 200;
  for (let i = 0; i < 30; i++) step(world, 1 / 60);
  expect(Math.hypot(particle.x - 5, particle.y - 5)).toBeGreaterThan(0);
});
