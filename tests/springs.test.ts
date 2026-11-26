import {
  createParticle,
  createWorld,
  spring,
  step,
  tether,
} from "decaf-physics";
import { expect, test } from "vitest";

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

test("a spring pulls two particles towards a set distance apart", () => {
  const world = createWorld({ drag: 6 });
  const a = createParticle({ x: 0, y: 0 });
  const b = createParticle({ x: 100, y: 0 });
  world.particles.push(a, b);
  world.forces.push(spring(a, b, { length: 50, stiffness: 4 }));

  for (let i = 0; i < 600; i++) step(world, 1 / 60);

  expect(distance(a, b)).toBeCloseTo(50, 3);
  // Equal masses meet in the middle.
  expect((a.x + b.x) / 2).toBeCloseTo(50, 3);
  expect(a.y).toBeCloseTo(0, 10);
});

test("a spring between coincident particles separates them without NaN", () => {
  const world = createWorld({ drag: 6 });
  const a = createParticle({ x: 30, y: 40 });
  const b = createParticle({ x: 30, y: 40 });
  world.particles.push(a, b);
  world.forces.push(spring(a, b, { length: 20 }));

  step(world, 1 / 60);
  for (const value of [a.x, a.y, b.x, b.y])
    expect(Number.isFinite(value)).toBe(true);
  expect(distance(a, b)).toBeGreaterThan(0);

  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  expect(distance(a, b)).toBeCloseTo(20, 3);
});

test("a coincident spring of zero length stays put without NaN", () => {
  const world = createWorld();
  const a = createParticle({ x: 5, y: 5 });
  const b = createParticle({ x: 5, y: 5 });
  world.particles.push(a, b);
  world.forces.push(spring(a, b));

  for (let i = 0; i < 10; i++) step(world, 1 / 60);

  expect([a.x, a.y, b.x, b.y]).toEqual([5, 5, 5, 5]);
});

test("a spring never moves a fixed end, and shares its pull by mass", () => {
  const world = createWorld({ drag: 6 });
  const fixed = createParticle({ x: 0, y: 0, fixed: true });
  const free = createParticle({ x: 0, y: 60 });
  world.particles.push(fixed, free);
  world.forces.push(spring(fixed, free, { length: 40 }));

  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  expect(fixed.x).toBe(0);
  expect(fixed.y).toBe(0);
  expect(free.y).toBeCloseTo(40, 3);

  // A particle three times as heavy moves a third as far.
  const light = createParticle({ x: 0, y: 0 });
  const heavy = createParticle({ x: 100, y: 0, mass: 3 });
  const pair = createWorld();
  pair.particles.push(light, heavy);
  pair.forces.push(spring(light, heavy, { length: 60 }));
  step(pair, 1 / 60);
  expect(light.x).toBeGreaterThan(0); // pulled towards the heavy one
  expect(light.x / (heavy.x - 100)).toBeCloseTo(-3, 10);
});

test("a spring's length defaults to the distance when made, and its options are read live", () => {
  const world = createWorld({ drag: 6 });
  const a = createParticle({ x: 0, y: 0 });
  const b = createParticle({ x: 30, y: 40 });
  world.particles.push(a, b);
  const options: { length?: number; stiffness?: number } = {};
  world.forces.push(spring(a, b, options));

  for (let i = 0; i < 60; i++) step(world, 1 / 60);
  expect(distance(a, b)).toBeCloseTo(50, 10);

  options.length = 80;
  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  expect(distance(a, b)).toBeCloseTo(80, 3);

  // Zero stiffness is slack: nothing is pulled.
  options.stiffness = 0;
  options.length = 10;
  const before = distance(a, b);
  step(world, 1 / 60);
  expect(distance(a, b)).toBeCloseTo(before, 3);
});

test("with World drag, a tethered particle that is displaced settles at its Home", () => {
  const world = createWorld({ drag: 6 });
  const home = { x: 100, y: 50 };
  const particle = createParticle({ x: 100, y: 50 });
  world.particles.push(particle);
  world.forces.push(tether(particle, home, { stiffness: 4 }));

  // Pushed away and sent off at speed.
  particle.x = 160;
  particle.y = 10;
  particle.px = 150;
  particle.py = 20;
  for (let i = 0; i < 600; i++) step(world, 1 / 60);

  expect(particle.x).toBeCloseTo(100, 3);
  expect(particle.y).toBeCloseTo(50, 3);
  expect(particle.x - particle.px).toBeCloseTo(0, 5);
});

test("a tether's Home and stiffness are read live on every Step", () => {
  const world = createWorld({ drag: 6 });
  const home = { x: 0, y: 0 };
  const options = { stiffness: 4 };
  const particle = createParticle();
  world.particles.push(particle);
  world.forces.push(tether(particle, home, options));

  home.x = 40;
  home.y = -30;
  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  expect(particle.x).toBeCloseTo(40, 3);
  expect(particle.y).toBeCloseTo(-30, 3);

  // Zero stiffness turns the tether off.
  options.stiffness = 0;
  home.x = 500;
  step(world, 1 / 60);
  expect(particle.x).toBeCloseTo(40, 3);
});

test("a tether never moves a fixed particle", () => {
  const world = createWorld();
  const particle = createParticle({ x: 10, y: 20, fixed: true });
  world.particles.push(particle);
  world.forces.push(tether(particle, { x: 90, y: 90 }, { stiffness: 4 }));

  for (let i = 0; i < 10; i++) step(world, 1 / 60);

  expect(particle.x).toBe(10);
  expect(particle.y).toBe(20);
});

test("a tethered particle with no drag swings past its Home and back", () => {
  const world = createWorld();
  const particle = createParticle({ x: 100, y: 0 });
  world.particles.push(particle);
  world.forces.push(tether(particle, { x: 0, y: 0 }, { stiffness: 2 }));

  let least = particle.x;
  for (let i = 0; i < 30; i++) {
    step(world, 1 / 60);
    least = Math.min(least, particle.x);
  }
  // Momentum carries it well beyond Home, nearly as far the other side.
  expect(least).toBeLessThan(-90);
});

test.each([1 / 60, 1 / 240])(
  "a tether of stiffness 1 bounces once a second, at %f s Steps",
  (dt) => {
    const world = createWorld();
    const particle = createParticle({ x: 100, y: 0 });
    world.particles.push(particle);
    world.forces.push(tether(particle, { x: 0, y: 0 }, { stiffness: 1 }));

    const half = Math.round(0.5 / dt);
    for (let i = 0; i < half; i++) step(world, dt);
    // Half a bounce: on the far side of Home.
    expect(particle.x).toBeCloseTo(-100, -1);
    for (let i = 0; i < half; i++) step(world, dt);
    // One bounce: back near where it started.
    expect(particle.x).toBeCloseTo(100, -1);
  },
);

test("tethered particles bounce alike whatever their mass", () => {
  const world = createWorld();
  const light = createParticle({ x: 100, y: 0, mass: 1 });
  const heavy = createParticle({ x: 100, y: 0, mass: 20 });
  world.particles.push(light, heavy);
  for (const particle of [light, heavy]) {
    world.forces.push(tether(particle, { x: 0, y: 0 }, { stiffness: 3 }));
  }

  for (let i = 0; i < 45; i++) {
    step(world, 1 / 60);
    expect(heavy.x).toBeCloseTo(light.x, 10);
  }
});

test("a very stiff spring or tether stays steady and never flies off", () => {
  const world = createWorld();
  const a = createParticle({ x: 0, y: 0 });
  const b = createParticle({ x: 100, y: 0 });
  const tethered = createParticle({ x: 100, y: 100 });
  world.particles.push(a, b, tethered);
  world.forces.push(
    spring(a, b, { length: 40, stiffness: 1000 }),
    tether(tethered, { x: 0, y: 0 }, { stiffness: 1000 }),
  );

  for (let i = 0; i < 600; i++) {
    step(world, 1 / 60);
    for (const particle of [a, b, tethered]) {
      expect(Math.abs(particle.x)).toBeLessThan(200);
      expect(Math.abs(particle.y)).toBeLessThan(200);
    }
  }
});

test("a spring bounces at its stiffness whatever the masses at its ends", () => {
  for (const mass of [1, 20]) {
    const world = createWorld();
    const a = createParticle({ x: 0, y: 0 });
    const b = createParticle({ x: 100, y: 0, mass });
    world.particles.push(a, b);
    world.forces.push(spring(a, b, { length: 50, stiffness: 1 }));

    for (let i = 0; i < 30; i++) step(world, 1 / 60);
    // Half a bounce: squeezed as far as it was stretched.
    expect(distance(a, b)).toBeCloseTo(0, -1);
    for (let i = 0; i < 30; i++) step(world, 1 / 60);
    // One bounce: stretched again.
    expect(distance(a, b)).toBeCloseTo(100, -1);
  }
});
