import {
  collide,
  createParticle,
  createWorld,
  edges,
  gravity,
  spring,
  step,
  tether,
} from "decaf-physics";
import { expect, test } from "vitest";

test("a particle under gravity falls by Verlet integration", () => {
  const world = createWorld();
  const particle = createParticle({ x: 5, y: 0 });
  world.particles.push(particle);
  world.forces.push(gravity({ x: 0, y: 100 }));

  // From rest, with a = 100 px/s² and dt = 0.1 s, each Step adds a·dt² = 1 px
  // to the distance covered by the Step before it: 1, then 1 + 1.
  step(world, 0.1);
  expect(particle.y).toBeCloseTo(1, 10);
  step(world, 0.1);
  expect(particle.y).toBeCloseTo(3, 10);
  expect(particle.x).toBe(5);
});

test("a fixed particle never moves", () => {
  const world = createWorld();
  const fixed = createParticle({ x: 10, y: 20, fixed: true });
  world.particles.push(fixed);
  world.forces.push(gravity({ x: 30, y: 100 }));

  for (let i = 0; i < 10; i++) step(world, 1 / 60);

  expect(fixed.x).toBe(10);
  expect(fixed.y).toBe(20);

  // Nothing is stored up either: once released it starts from rest.
  world.forces.length = 0;
  fixed.fixed = false;
  step(world, 1 / 60);
  expect(fixed.x).toBe(10);
  expect(fixed.y).toBe(20);
});

test("zero mass produces finite numbers", () => {
  const world = createWorld();
  const weightless = createParticle({ x: 1, y: 2, mass: 0 });
  world.particles.push(weightless);
  world.forces.push(gravity({ x: 0, y: 100 }));
  // A Force that pushes regardless of mass, which would divide by zero.
  world.forces.push((world) => {
    for (const particle of world.particles) particle.fx += 50;
  });

  for (let i = 0; i < 10; i++) step(world, 1 / 60);

  expect(Number.isFinite(weightless.x)).toBe(true);
  expect(Number.isFinite(weightless.y)).toBe(true);
});

test("a particle without mass is treated as fixed: nothing in the simulation moves it, but others still collide with it", () => {
  for (const mass of [0, -1]) {
    const world = createWorld({ drag: 6 });
    // Overlapping the left edge, pushed by gravity, tied by a spring and a
    // tether, and overlapped by another particle.
    const weightless = createParticle({ x: 5, y: 50, radius: 10, mass });
    const other = createParticle({ x: 15, y: 50, radius: 10 });
    world.particles.push(weightless, other);
    world.forces.push(
      gravity({ x: 0, y: 100 }),
      spring(weightless, other, { length: 50 }),
      tether(weightless, { x: 80, y: 80 }),
    );
    world.constraints.push(
      collide(),
      edges({ x: 0, y: 0, width: 100, height: 100 }, "bounce"),
    );

    for (let i = 0; i < 300; i++) step(world, 1 / 60);

    expect(weightless.x).toBe(5);
    expect(weightless.y).toBe(50);
    // The other particle was pushed clear and pulled out to the spring's length.
    expect(other.x - weightless.x).toBeGreaterThan(19);
  }
});

test("Forces and Constraints are each called once per Step with the World and the timestep", () => {
  const world = createWorld();
  const particle = createParticle();
  world.particles.push(particle);
  const calls: string[] = [];

  world.forces.push((given, dt) => {
    calls.push(`force ${given === world} ${dt} at ${particle.x}`);
    particle.fx += 100;
  });
  world.constraints.push((given, dt) => {
    // A Constraint runs after movement, so it sees the new position.
    calls.push(`constraint ${given === world} ${dt} at ${particle.x}`);
  });

  step(world, 0.5);

  expect(calls).toEqual(["force true 0.5 at 0", "constraint true 0.5 at 25"]);
});

test("the gravity vector is read live on every Step", () => {
  const world = createWorld();
  const particle = createParticle();
  world.particles.push(particle);
  const vector = { x: 0, y: 100 };
  world.forces.push(gravity(vector));

  step(world, 0.1);
  expect(particle.y).toBeCloseTo(1, 10);
  expect(particle.x).toBe(0);

  // Turn gravity sideways. The particle keeps the 1 px per Step it has
  // downwards and gains 1 px across.
  vector.x = 100;
  vector.y = 0;
  step(world, 0.1);
  expect(particle.y).toBeCloseTo(2, 10);
  expect(particle.x).toBeCloseTo(1, 10);
});

test("drag on the World slows a moving particle, and no drag leaves it alone", () => {
  const coast = (drag: number) => {
    const world = createWorld({ drag });
    const particle = createParticle();
    particle.px = -10; // moving 10 px per Step to the right
    world.particles.push(particle);
    step(world, 0.1);
    return particle.x;
  };

  expect(coast(0)).toBe(10);
  expect(coast(2)).toBeGreaterThan(0);
  expect(coast(2)).toBeLessThan(10);
  expect(coast(4)).toBeLessThan(coast(2));
});

test("drag can be changed on a running World", () => {
  const world = createWorld();
  const particle = createParticle();
  particle.px = -10;
  world.particles.push(particle);

  world.drag = 5;
  step(world, 0.1);

  expect(particle.x).toBeLessThan(10);
});

test("the World's random function repeats for a seed and differs between seeds", () => {
  const draw = (seed?: number) => {
    const world = createWorld({ seed });
    return [world.random(), world.random(), world.random(), world.random()];
  };

  expect(draw(7)).toEqual(draw(7));
  expect(draw(7)).not.toEqual(draw(8));
  // Leaving the seed out is still repeatable.
  expect(draw()).toEqual(draw());

  for (const value of [...draw(7), ...draw(8), ...draw()]) {
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThan(1);
  }
  expect(new Set(draw(7)).size).toBe(4);
});

test("the same inputs and timesteps give identical results", () => {
  const run = () => {
    const world = createWorld({ drag: 0.8, seed: 42 });
    for (let i = 0; i < 20; i++) {
      world.particles.push(
        createParticle({ x: i * 3.7, y: i * -1.3, mass: 1 + (i % 4) }),
      );
    }
    world.forces.push(gravity({ x: 12.5, y: 980 }));
    // A Force that draws on the World's seeded randomness.
    world.forces.push((world) => {
      for (const particle of world.particles) {
        particle.fx += (world.random() - 0.5) * 1000;
        particle.fy += (world.random() - 0.5) * 1000;
      }
    });

    // Uneven timesteps, as a real frame loop would give.
    for (let i = 0; i < 200; i++) step(world, i % 3 === 0 ? 1 / 60 : 1 / 144);
    return world.particles.map(({ x, y, px, py }) => [x, y, px, py]);
  };

  const first = run();
  expect(run()).toEqual(first);
  expect(first.flat().every(Number.isFinite)).toBe(true);
  // The run did something: the first particle has left where it started.
  expect(first[0]).not.toEqual([0, 0, 0, 0]);
});
